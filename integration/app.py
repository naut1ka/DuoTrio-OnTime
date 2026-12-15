import logging
import math
import os
import time
from datetime import datetime
from threading import Lock

import requests
from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

app = Flask(__name__)
app.logger.setLevel(logging.INFO)
app.config['MAX_CONTENT_LENGTH'] = 32768
BASE = {name: os.environ.get(name + '_BASE_URL', url).rstrip('/') for name, url in {
    'ONTIME': 'https://duotrio.stei.fun/api',
    'SABEB': 'https://sabeb.stei.fun/api',
    'BISIN': 'https://bisin.stei.fun/api',
}.items()}
cache = {}
cache_lock = Lock()


class Failure(Exception):
    def __init__(self, status, message, retry=None):
        self.status, self.message, self.retry = status, message, retry


@app.errorhandler(Failure)
def failure(err):
    payload = {'message': err.message}
    if err.status == 503 and isinstance(err.retry, int):
        payload['retry_after_seconds'] = err.retry
    response = jsonify(payload)
    response.status_code = err.status
    if err.retry:
        response.headers['Retry-After'] = err.retry
    return response


@app.errorhandler(HTTPException)
def http_failure(err):
    return jsonify(message=err.description), err.code


def sabeb_wait(response):
    try:
        body = response.json()
    except ValueError:
        body = {}
    seconds = body.get('retry_after_seconds') if isinstance(body, dict) else None
    header = response.headers.get('Retry-After')
    def positive(value):
        text = str(value).strip()
        return int(text) if len(text) <= 9 and text.isdecimal() else 0
    return max(positive(seconds), positive(header)) or 30


def call(service, path, method='GET', **kwargs):
    nearby = service == 'SABEB' and path == '/places/nearby'
    if nearby:
        kwargs['headers'] = {'X-Client-Id': 'DuoTrio'}
    try:
        response = requests.request(method, BASE[service] + path, timeout=(3, 45 if nearby else 10),
                                    allow_redirects=False, **kwargs)
        app.logger.info('%s %s %s', service, path, response.status_code)
        if response.status_code != 200:
            status = response.status_code
            if nearby and status == 503:
                raise Failure(503, 'Pencarian destinasi Sabeb sedang sibuk', sabeb_wait(response))
            if status not in (400, 401, 403, 404, 429):
                status = 503
            raise Failure(status, f'{service} membalas HTTP {response.status_code}',
                          response.headers.get('Retry-After'))
        result = response.json()
        if not isinstance(result, dict):
            raise ValueError()
        return result
    except (requests.RequestException, ValueError) as err:
        raise Failure(503, f'Respons {service} tidak tersedia', 30 if nearby else None) from err


def point(lat, lon):
    return all(type(v) in (int, float) and -bound <= v <= bound
               for v, bound in ((lat, 90), (lon, 180)))


@app.get('/api/health')
def health():
    return {'service': 'ontime-integration', 'status': 'ok'}


@app.get('/api/places')
def places():
    try:
        lat, lon = float(request.args['lat']), float(request.args['lon'])
        radius = int(request.args.get('radius', 1500))
        limit = int(request.args.get('limit', 10))
    except (KeyError, ValueError):
        raise Failure(400, 'Periksa lat, lon, radius, dan limit')
    if not point(lat, lon) or not 200 <= radius <= 20000 or not 1 <= limit <= 200:
        raise Failure(400, 'Koordinat, radius, atau limit di luar rentang')
    params = dict(lat=lat, lng=lon, radius=radius, limit=limit)
    if request.args.get('category'):
        params['category'] = request.args['category']
    data = call('SABEB', '/places/nearby', params=params)
    if not isinstance(data.get('places'), list):
        raise Failure(503, 'Format daftar destinasi Sabeb berubah')
    items = [dict(id=p['id'], name=p['name'], location=[p['lat'], p['lng']])
             for p in data['places'] if isinstance(p, dict)
             and isinstance(p.get('id'), str) and p['id']
             and isinstance(p.get('name'), str) and p['name']
             and point(p.get('lat'), p.get('lng'))]
    if data['places'] and not items:
        raise Failure(503, 'Format destinasi Sabeb berubah')
    meta = data.get('meta')
    return {'items': items, 'meta': meta if isinstance(meta, dict) else {}}


def route_stop(row):
    expanded = row['expand']
    stop = expanded['stop']
    coord = [stop['latitude'], stop['longitude']]
    route_id, sequence = row['route'], row['sequence']
    if not point(*coord) or type(sequence) != int:
        raise ValueError('Invalid stop')
    if not all(isinstance(v, str) and v for v in
               (route_id, stop['id'], stop['name'], expanded['route']['name'])):
        raise ValueError('Invalid route')
    return route_id, sequence, stop, expanded['route']['name'], coord


def route_stops():
    with cache_lock:
        age = time.monotonic() - cache.get('at', -math.inf)
        if age < 300:
            return cache['rows'], 'cached'
        rows = []
        try:
            for page in range(1, 21):
                data = call('BISIN', '/collections/route_stops/records',
                            params=dict(page=page, perPage=100, expand='route,stop'))
                if not isinstance(data.get('items'), list) or type(data.get('totalPages')) != int:
                    raise Failure(503, 'Format rute Bis.In berubah')
                rows.extend(route_stop(row) for row in data['items'])
                if page >= data['totalPages']:
                    break
            else:
                raise Failure(503, 'Daftar rute terlalu besar')
        except (Failure, KeyError, TypeError, ValueError) as err:
            if age < 3600:
                return cache['rows'], 'cached'
            if isinstance(err, Failure):
                raise
            raise Failure(503, 'Format rute Bis.In berubah') from err
        cache.update(rows=rows, at=time.monotonic())
        return rows, 'ok'


def meters(p, q):
    a, b = map(math.radians, p)
    c, d = map(math.radians, q)
    h = math.sin((a-c)/2)**2 + math.cos(a)*math.cos(c)*math.sin((b-d)/2)**2
    return 12742000 * math.asin(math.sqrt(min(1, h)))


def bus_options(origin, destination, radius):
    rows, status = route_stops()
    groups = {}
    for route_id, sequence, stop, name, coord in rows:
        groups.setdefault(route_id, []).append((sequence, stop, name,
                                                    meters(origin, coord), meters(destination, coord)))
    options = []
    for route_id, stops in groups.items():
        candidates = [(a[3]+b[4], a, b) for a in stops if a[3] <= radius for b in stops
                      if b[4] <= radius and a[0] < b[0] and a[1]['id'] != b[1]['id']]
        if candidates:
            distance, a, b = min(candidates, key=lambda item: item[0])
            options.append(dict(routeId=route_id, routeName=a[2], boardingStop=a[1]['name'],
                                boardingStopId=a[1]['id'], alightingStop=b[1]['name'],
                                boardingStopLocation=[a[1]['latitude'], a[1]['longitude']],
                                alightingStopLocation=[b[1]['latitude'], b[1]['longitude']],
                                accessDistanceM=round(distance), etaMinutes=None))
    options.sort(key=lambda x: x['accessDistanceM'])
    key = os.getenv('BISIN_API_KEY')
    eta_status = 'not_requested'
    if key and options:
        first = options[0]
        try:
            data = call('BISIN', '/bisin/arrivals', params={'stop_id': first['boardingStopId']},
                        headers={'X-API-Key': key})
            arrivals = data['arrivals']
            if not isinstance(arrivals, list):
                raise ValueError('Invalid arrivals')
            eta = next((a['eta_minutes'] for a in arrivals
                        if a['route']['id'] == first['routeId']), None)
            if eta is not None and (type(eta) not in (int, float) or not 0 <= eta < math.inf):
                raise ValueError('Invalid ETA')
            first['etaMinutes'] = eta
            eta_status = 'ok'
        except (Failure, KeyError, TypeError, ValueError):
            eta_status = 'unavailable'
    return options, status, eta_status


def validate_prediction(data):
    if 'latestSafe' not in data:
        raise Failure(503, 'Format prediksi OnTime berubah')
    slot = data['latestSafe']
    if slot is None:
        return
    try:
        departure = datetime.fromisoformat(slot['departure'])
        duration = slot['durationMinutes']
        if departure.tzinfo is None or type(duration) != int or duration < 1:
            raise ValueError('Invalid slot')
    except (KeyError, TypeError, ValueError) as err:
        raise Failure(503, 'Format prediksi OnTime berubah') from err


@app.post('/api/trip-options')
def trip_options():
    auth = request.headers.get('Authorization', '')
    if not auth.lower().startswith('bearer ') or not auth[7:].strip():
        raise Failure(401, 'Login OnTime diperlukan')
    body = request.get_json()
    if not isinstance(body, dict):
        raise Failure(400, 'Body harus objek JSON')
    for field in ('origin', 'destination'):
        p = body.get(field)
        if not isinstance(p, list) or len(p) != 2 or not point(*p):
            raise Failure(400, 'Periksa koordinat ' + field)
    radius = body.get('stopRadiusM', 800)
    if type(radius) != int or not 50 <= radius <= 3000:
        raise Failure(400, 'stopRadiusM harus 50–3000')
    payload = {k: body.get(k) for k in ('origin', 'destination', 'vehicle', 'targetArrival')}
    prediction = call('ONTIME', '/predict', 'POST', json=payload, headers={'Authorization': auth})
    validate_prediction(prediction)
    try:
        options, status, eta = bus_options(body['origin'], body['destination'], radius)
    except Failure:
        options, status, eta = [], 'unavailable', 'unavailable'
    return {'prediction': prediction, 'busOptions': options, 'sources': {'bisin': status, 'eta': eta}}
