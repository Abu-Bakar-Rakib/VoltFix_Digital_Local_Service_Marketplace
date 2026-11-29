from rest_framework.response import Response

def api_success(data=None, message=None, status_code=200, meta=None):
    payload = {
        'success': True,
    }
    if message is not None:
        payload['message'] = message
    if data is not None:
        payload['data'] = data
    if meta is not None:
        payload['meta'] = meta
    return Response(payload, status=status_code)

def api_error(message, code='BAD_REQUEST', status_code=400, details=None):
    payload = {
        'success': False,
        'error': {
            'code': code,
            'message': message,
        }
    }
    if details is not None:
        payload['error']['details'] = details
    return Response(payload, status=status_code)
