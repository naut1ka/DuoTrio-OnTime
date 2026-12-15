"""Run reproducible failure scenarios on loopback. Start a fresh process per case."""
import argparse
import os
from threading import Thread

from flask import Flask, request
from werkzeug.serving import make_server

import app as integration

SCENARIOS = ('normal', 'empty', 'quota', 'sabeb-down', 'routes-down', 'eta-denied', 'core-down', 'no-key')


def upstream(scenario):
    fixture = Flask('upstream_fixture')

    @fixture.get('/places/nearby')
    def places():
        if scenario == 'quota':
            return {'message': 'quota'}, 429, {'Retry-After': '15'}
        if scenario == 'sabeb-down':
            return {'error': 'upstream_unavailable', 'retry_after_seconds': 30}, 503
        items = [] if scenario == 'empty' else [
            {'id': 'demo', 'name': 'Destinasi uji', 'lat': -6.9219415, 'lng': 107.6074435}]
        return {'places': items}

    @fixture.post('/predict')
    def predict():
        if scenario == 'core-down':
            return {'error': 'offline'}, 503
        if request.headers.get('Authorization') != 'Bearer demo-local':
            return {'error': 'invalid fixture token'}, 401
        return {'latestSafe': None}

    @fixture.get('/collections/route_stops/records')
    def records():
        if scenario == 'routes-down':
            return {'message': 'offline'}, 503
        rows = []
        for seq, (name, lat, lon) in enumerate([('Naik', -6.9013, 107.6582),
                                               ('Turun', -6.9219415, 107.6074435)]):
            stop = dict(id=name, name=name, latitude=lat, longitude=lon)
            rows.append(dict(route='demo', sequence=seq, expand=dict(stop=stop, route=dict(name='Rute uji'))))
        return {'items': rows, 'totalPages': 1}

    @fixture.get('/bisin/arrivals')
    def arrivals():
        if scenario == 'eta-denied':
            return {'message': 'denied'}, 403
        return {'arrivals': [{'route': {'id': 'demo'}, 'eta_minutes': 0}]}

    return fixture


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scenario', choices=SCENARIOS)
    args = parser.parse_args()
    os.environ['BISIN_API_KEY'] = '' if args.scenario == 'no-key' else 'fixture-only'
    os.environ['NO_PROXY'] = '127.0.0.1'
    with make_server('127.0.0.1', 0, upstream(args.scenario)) as server:
        integration.BASE.update(dict.fromkeys(integration.BASE, f'http://127.0.0.1:{server.server_port}'))
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            integration.app.run(host='127.0.0.1', port=8082, debug=False, use_reloader=False)
        finally:
            server.shutdown()
