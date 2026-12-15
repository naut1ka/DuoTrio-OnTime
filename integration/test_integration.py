import unittest
from unittest.mock import Mock, patch
import requests
import app

ORIGIN = [-6.9013, 107.6582]
DEST = [-6.9219415, 107.6074435]
BODY = dict(origin=ORIGIN, destination=DEST, vehicle='car', targetArrival='2030-01-01T08:00:00+07:00')


def stop(seq, name, coord):
    return dict(sequence=seq, route='A', expand=dict(route=dict(name='Rute A'),
                stop=dict(id=name, name=name, latitude=coord[0], longitude=coord[1])))


class Integration(unittest.TestCase):
    def setUp(self):
        app.cache.clear()
        self.client = app.app.test_client()
        self.mode = ''
        self.calls = []
        self.addCleanup(patch.stopall)
        patch.dict(app.os.environ, BISIN_API_KEY='test-only').start()
        patch.object(app.requests, 'request', side_effect=self.upstream).start()

    def upstream(self, method, url, **kw):
        self.calls.append((url, kw))
        status = 200
        if url.endswith('/predict'):
            if self.mode == 'expired':
                status = 401
            if self.mode == 'core-down':
                status = 503
            data = {} if self.mode == 'core-shape' else {'latestSafe': None}
            if self.mode == 'core-slot-shape':
                data = {'latestSafe': {'departure': 'bad-date', 'durationMinutes': '24'}}
        elif url.endswith('/places/nearby'):
            self.assertIn('lng', kw['params'])
            self.assertEqual(kw['headers'], {'X-Client-Id': 'DuoTrio'})
            self.assertEqual(kw['timeout'], (3, 45))
            if self.mode == 'quota':
                status = 429
            elif self.mode == 'sabeb-down':
                raise requests.Timeout()
            data = {'places': [] if self.mode == 'empty' else [dict(id='p', name='Museum', lat=DEST[0], lng=DEST[1])]}
            if self.mode == 'sabeb-shape':
                data = {'places': [{'name': 'Museum', 'lat': 'oops'}]}
        elif url.endswith('/records'):
            if self.mode == 'timeout':
                raise requests.Timeout()
            data = dict(totalPages=2, items=[stop(1,'Cicaheum',ORIGIN)] if kw['params']['page']==1
                        else [stop(3,'Alun-alun',DEST)])
            if self.mode == 'routes-shape':
                data['items'] = [{'expand': None}]
        else:
            self.assertTrue(url.endswith('/arrivals'))
            self.assertEqual(kw['headers'], {'X-API-Key':'test-only'})
            if self.mode == 'eta-denied':
                status = 403
            data = {'arrivals':[{'route':{'id':'A'},'eta_minutes':7}]}
            if self.mode == 'eta-other-route':
                data['arrivals'][0]['route']['id'] = 'B'
            elif self.mode == 'eta-shape':
                data['arrivals'][0]['eta_minutes'] = 'soon'
        response = Mock(status_code=status, headers={'Retry-After':'15'} if status==429 else {})
        response.json.return_value = data
        return response

    def trip(self, **changes):
        return self.client.post('/api/trip-options', json={**BODY, **changes},
                                headers={'Authorization':'Bearer demo'})

    def test_pipeline(self):
        place = self.client.get('/api/places?lat=-6.92&lon=107.6').json['items'][0]
        result = self.trip(destination=place['location'])
        self.assertEqual(result.status_code,200)
        self.assertEqual(result.json['busOptions'][0]['etaMinutes'],7)
        self.assertEqual(result.json['sources']['bisin'],'ok')
        self.assertEqual(self.calls[1][1]['headers'],{'Authorization':'Bearer demo'})
        self.assertEqual(self.trip(origin=DEST,destination=ORIGIN).json['busOptions'],[])

    def test_validation(self):
        self.assertEqual(self.client.get('/api/places?lat=91&lon=107').status_code,400)
        self.assertEqual(self.client.post('/api/trip-options',json=BODY).status_code,401)
        self.assertEqual(self.trip(destination=[]).status_code,400)
        self.assertFalse(self.calls)

    def test_upstream_errors(self):
        for mode, code in [('expired',401),('core-down',503)]:
            self.mode = mode
            self.assertEqual(self.trip().status_code,code)
        self.mode = 'quota'
        r = self.client.get('/api/places?lat=0&lon=1')
        self.assertEqual((r.status_code,r.headers['Retry-After']),(429,'15'))
        self.mode = 'empty'
        self.assertEqual(self.client.get('/api/places?lat=0&lon=1').json['items'],[])

    def test_sabeb_busy_no_retry(self):
        for body, headers, wait in [
            ({'error': 'upstream_unavailable', 'retry_after_seconds': 37}, {}, 37),
            ({}, {'Retry-After': '42'}, 42),
            ({'retry_after_seconds': -1}, {}, 30),
            (None, {}, 30),
        ]:
            upstream = Mock(status_code=503, headers=headers)
            upstream.json.return_value = body
            with patch.object(app.requests, 'request', return_value=upstream) as send:
                response = self.client.get('/api/places?lat=0&lon=1&radius=1500')
                send.assert_called_once()
                self.assertEqual(send.call_args.kwargs['params']['radius'], 1500)
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.headers['Retry-After'], str(wait))
                self.assertEqual(response.json['retry_after_seconds'], wait)

    def test_partial_results(self):
        self.mode = 'timeout'
        r = self.trip()
        self.assertEqual((r.status_code,r.json['sources']['bisin']),(200,'unavailable'))
        self.assertIn('prediction',r.json)
        self.mode = 'eta-denied'
        r = self.trip()
        self.assertEqual(r.json['sources']['eta'],'unavailable')
        self.assertIsNone(r.json['busOptions'][0]['etaMinutes'])
        self.mode = 'timeout'
        app.cache['at'] -= 305
        self.assertEqual(self.trip().json['sources']['bisin'],'cached')

    def test_places_contract_and_dependency_errors(self):
        response = self.client.get('/api/places?lat=-6.92&lon=107.6&radius=800&limit=2&category=budaya')
        self.assertEqual(response.json, {'items': [{'id': 'p', 'name': 'Museum',
                                                   'location': DEST}], 'meta': {}})
        self.assertEqual(self.calls[0][1]['params'], dict(lat=-6.92, lng=107.6,
                                                          radius=800, limit=2, category='budaya'))
        for mode in ('sabeb-down', 'sabeb-shape'):
            with self.subTest(mode=mode):
                self.mode = mode
                result = self.client.get('/api/places?lat=0&lon=1')
                self.assertEqual(result.status_code, 503)
                self.assertIsInstance(result.json['message'], str)

    def test_route_cache_survives_bad_refresh_and_recovers_after_expiry(self):
        self.assertEqual(self.trip().json['sources']['bisin'], 'ok')
        app.cache['at'] -= 305
        self.mode = 'routes-shape'
        result = self.trip().json
        self.assertEqual(result['sources']['bisin'], 'cached')
        self.assertEqual(result['busOptions'][0]['routeId'], 'A')
        app.cache['at'] -= 3600
        result = self.trip().json
        self.assertEqual((result['sources']['bisin'], result['busOptions']), ('unavailable', []))
        self.mode = ''
        self.assertEqual(self.trip().json['sources']['bisin'], 'ok')

    def test_eta_state_and_no_key(self):
        for mode, status in [('eta-other-route', 'ok'), ('eta-shape', 'unavailable')]:
            with self.subTest(mode=mode):
                self.mode = mode
                result = self.trip().json
                self.assertEqual(result['sources']['eta'], status)
                self.assertIsNone(result['busOptions'][0]['etaMinutes'])
        self.calls.clear()
        with patch.dict(app.os.environ, BISIN_API_KEY=''):
            result = self.trip().json
        self.assertEqual(result['sources']['eta'], 'not_requested')
        self.assertTrue(result['busOptions'])
        self.assertFalse(any(url.endswith('/arrivals') for url, _ in self.calls))

    def test_search_parameter_bounds(self):
        for suffix in ('lon=107', 'lat=0&lon=1&radius=199', 'lat=0&lon=1&radius=20001',
                       'lat=0&lon=1&limit=0', 'lat=0&lon=1&limit=201', 'lat=NaN&lon=0'):
            with self.subTest(query=suffix):
                response = self.client.get('/api/places?' + suffix)
                self.assertEqual(response.status_code, 400)
                self.assertIn('message', response.json)
        self.assertFalse(self.calls)
        for radius, limit in ((200, 1), (20000, 200)):
            self.assertEqual(self.client.get(f'/api/places?lat=0&lon=0&radius={radius}&limit={limit}').status_code, 200)

    def test_bus_radius_bounds_and_cached_lookup(self):
        for radius in (49, 3001, True, '800'):
            self.assertEqual(self.trip(stopRadiusM=radius).status_code, 400)
        self.assertFalse(self.calls)
        for radius, expected in ((50, 'ok'), (3000, 'cached')):
            response = self.trip(stopRadiusM=radius)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json['sources']['bisin'], expected)
        pages = [kw['params']['page'] for url, kw in self.calls if url.endswith('/records')]
        self.assertEqual(pages, [1, 2])

    def test_mobile_protocol_errors(self):
        self.assertEqual(self.client.get('/api/health').json['status'], 'ok')
        self.assertEqual(self.client.get('/api/trip-options').status_code, 405)
        self.assertEqual(self.trip(stopRadiusM=3001).status_code, 400)
        headers = {'Authorization': 'Bearer demo'}
        self.assertEqual(self.client.post('/api/trip-options', data='{}', headers=headers).status_code, 415)
        self.assertEqual(self.client.post('/api/trip-options', data='{', headers=headers,
                                         content_type='application/json').status_code, 400)
        for mode in ('core-shape', 'core-slot-shape'):
            self.mode = mode
            self.assertEqual(self.trip().status_code, 503)


if __name__ == '__main__':
    unittest.main(verbosity=2)
