"""Mobile flow over HTTP with a real local core and simulated partners."""
import importlib.util
import json
import os
import sys
import threading
import unittest
from contextlib import ExitStack, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import requests
from flask import Flask, request
from werkzeug.serving import make_server

import app as integration

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = [-6.9013, 107.6582]
DEST = [-6.9219415, 107.6074435]
KEY = 'local-test-key-' * 3


@contextmanager
def serve(app):
    server = make_server('127.0.0.1', 0, app)
    worker = threading.Thread(target=server.serve_forever)
    worker.start()
    try:
        yield f'http://127.0.0.1:{server.server_port}/api'
    finally:
        server.shutdown()
        worker.join()
        server.server_close()


def stop(sequence, name, coord):
    return {'sequence': sequence, 'route': 'A', 'expand': {
        'route': {'name': 'Rute A'}, 'stop': {'id': name, 'name': name,
                                              'latitude': coord[0], 'longitude': coord[1]}
    }}


class MobileOverHTTP(unittest.TestCase):
    def test_full_flow_and_authentication_boundaries(self):
        partners = Flask('test_partners')

        @partners.get('/api/places/nearby')
        def places():
            self.assertNotIn('Authorization', request.headers)
            return {'places': [{'id': 'demo', 'name': 'Microlibrary', 'lat': DEST[0], 'lng': DEST[1]}]}

        @partners.get('/api/collections/route_stops/records')
        def routes():
            self.assertNotIn('Authorization', request.headers)
            return {'totalPages': 1, 'items': [stop(1, 'Cicaheum', ORIGIN), stop(3, 'Alun-alun', DEST)]}

        @partners.get('/api/bisin/arrivals')
        def arrivals():
            self.assertNotIn('Authorization', request.headers)
            self.assertEqual(request.headers.get('X-API-Key'), KEY)
            self.assertEqual(request.args.get('stop_id'), 'Cicaheum')
            return {'arrivals': [{'route': {'id': 'A'}, 'eta_minutes': 0}]}

        integration.cache.clear()
        self.addCleanup(integration.cache.clear)
        with ExitStack() as stack:
            temp = stack.enter_context(TemporaryDirectory())
            stack.enter_context(patch.object(sys, 'path', [str(ROOT / 'core'), *sys.path]))
            stack.enter_context(patch.dict(os.environ, DB_PATH=str(Path(temp) / 'test.sqlite'),
                                           JWT_SECRET='local-test-secret-' * 3, BISIN_API_KEY=KEY,
                                           PARTNER_KEYS=json.dumps({'test': KEY})))
            spec = importlib.util.spec_from_file_location('core_under_test', ROOT / 'core/app.py')
            core = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(core)
            stack.enter_context(patch('prediction.fetch', return_value={}))
            stack.enter_context(patch('prediction.route_minutes', return_value=24))
            core_url = stack.enter_context(serve(core.app))
            partner_url = stack.enter_context(serve(partners))
            stack.enter_context(patch.dict(integration.BASE, ONTIME=core_url, SABEB=partner_url, BISIN=partner_url))
            url = stack.enter_context(serve(integration.app))
            self.exercise(core_url, url)

    def exercise(self, core, api):
        credentials = {'email': 'mobile-test@example.org', 'password': 'local-test-password'}
        with requests.Session() as client:
            client.trust_env = False
            self.assertEqual(client.get(api + '/health', timeout=3).status_code, 200)
            self.assertEqual(client.post(core + '/auth/register', json=credentials, timeout=3).status_code, 201)
            login = client.post(core + '/auth/login', json=credentials, timeout=3)
            self.assertEqual(login.status_code, 200)
            auth = {'Authorization': 'Bearer ' + login.json()['token']}
            places = client.get(api + '/places', params={'lat': DEST[0], 'lon': DEST[1]}, timeout=3)
            self.assertEqual(places.status_code, 200)
            body = {'origin': ORIGIN, 'destination': places.json()['items'][0]['location'], 'vehicle': 'car',
                    'targetArrival': (datetime.now(timezone.utc) + timedelta(hours=4)).isoformat()}
            result = client.post(api + '/trip-options', json=body, headers=auth, timeout=3)
            self.assertEqual(result.status_code, 200)
            self.assertGreater(result.json()['prediction']['latestSafe']['durationMinutes'], 0)
            self.assertEqual(result.json()['busOptions'][0]['alightingStop'], 'Alun-alun')
            self.assertEqual(result.json()['busOptions'][0]['boardingStopLocation'], ORIGIN)
            self.assertEqual(result.json()['busOptions'][0]['alightingStopLocation'], DEST)
            self.assertEqual(result.json()['busOptions'][0]['etaMinutes'], 0)
            self.assertEqual(result.json()['sources']['eta'], 'ok')
            walk = {**body, 'destination': result.json()['busOptions'][0]['boardingStopLocation'],
                    'vehicle': 'walk'}
            access = client.post(core + '/predict', json=walk, headers=auth, timeout=3)
            self.assertEqual(access.status_code, 200)
            self.assertEqual(access.json()['latestSafe']['source'], 'walking_estimate')
            self.assertEqual(access.json()['latestSafe']['durationMinutes'], 1)
            partner = {'X-API-Key': KEY}
            self.assertEqual(client.post(core + '/predict', json=body, headers=partner, timeout=3).status_code, 200)
            self.assertEqual(client.post(api + '/trip-options', json=body, headers=partner, timeout=3).status_code, 401)
            self.assertEqual(client.post(api + '/trip-options', json=body,
                                         headers={'Authorization': 'Bearer invalid'}, timeout=3).status_code, 401)
            body['targetArrival'] = '2020-01-01T08:00:00+07:00'
            self.assertEqual(client.post(api + '/trip-options', json=body, headers=auth, timeout=3).status_code, 400)


if __name__ == '__main__':
    unittest.main(verbosity=2)
