import swagger from '../core/swagger.html';
import openapi from '../core/openapi.json';

export default {
    fetch(request) {
        const { pathname } = new URL(request.url);
        const isDocs = pathname === '/api/docs' || pathname === '/api/docs/';
        if (!isDocs && pathname !== '/api/openapi.json') {
            return new Response('Not found', { status: 404 });
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
        }

        const contentType = isDocs ? 'text/html; charset=utf-8' : 'application/json';
        const body = isDocs ? swagger : JSON.stringify(openapi);
        return new Response(request.method === 'HEAD' ? null : body, {
            headers: { 'Content-Type': contentType, 'Cache-Control': 'no-cache' },
        });
    },
};
