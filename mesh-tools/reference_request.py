"""Ask Nano Banana 3 how a pose of the puppet should look, to compare the rig against.

    GEMINI_API_KEY=… python mesh-tools/reference_request.py [leg-stretch|lean-out]

Sends assets/references/<name>-rig.png (a render or screenshot of the rig in a pose) and writes
assets/references/<name>-nano-banana.png at the same size: the same picture redrawn as the prompt
for that name asks. Each call costs money, and the model is not deterministic.
"""
import base64, io, json, sys, urllib.request
from pathlib import Path
from PIL import Image
from parts_request import _key

root = Path(__file__).resolve().parents[1]

LEG_STRETCH = (
    'This is a 2D puppet of a cartoon girl whose legs are deformed wrongly. Redraw this exact image with ONE change: '
    'her legs drawn with correct anatomy for this same pose. Her left leg (on the left of the image) is raised and '
    'swung out sideways with the knee bent, the foot hovering where it is now; her right leg stands straight. Keep the '
    'pose: the same position of both shoes, the same lean of the hips. Draw the raised thigh pivoting at a proper hip '
    'joint high under the shirt hem, with the outer curve of the hip and buttock rounding naturally into the thigh, the '
    'crotch and inner thigh correct, and the trousers folding naturally at the hip and knee. Everything else stays '
    'pixel-identical: the same canvas, head, hair, face, shirt, arms, the same art style, line weight and colours, on '
    'the same plain background.'
)
LEAN_OUT = (
    'This is a 2D puppet of a cartoon girl, leaning out to the left of the image to reach for something far away '
    'beyond her fingertips, at about her waist height. Redraw this exact character in a natural, dynamic version of '
    'this reaching lean, as an animator would key it. Her weight is fully on her left leg (on the left of the image), '
    'which is straight, its shoe planted where it is now. Her pelvis tilts: the hip over that front leg is lower and '
    'the other hip higher. Her back bends sideways towards the reach in one smooth curve from the hips up, her '
    'shoulders tilting with it: the reaching shoulder pushed out and down towards the target, the other one raised. '
    'Her reaching arm (on the left of the image) stretches straight out towards the target, fingers extended. Her '
    'other leg is raised off the ground, nearly straight, swung out sideways behind her for balance, its shoe lifted. '
    'Her other arm is extended up and out to the right for balance. Her head turns and tilts a little forwards, '
    'towards the reach, her eyes on the target. Keep the same character design: the same face, hair, red headband, '
    'blue shirt, dark trousers and brown shoes, the same art style, line weight and colours, the same scale, on the '
    'same plain background, the whole figure in the picture.'
)
PROMPTS = {'leg-stretch': LEG_STRETCH, 'lean-out': LEAN_OUT}


def main():
    name = sys.argv[1] if len(sys.argv) > 1 else 'leg-stretch'
    source = root / f'assets/references/{name}-rig.png'
    target = root / f'assets/references/{name}-nano-banana.png'
    body = {
        'model': 'gemini-nano-banana-3',
        'input': [
            {'type': 'image', 'mime_type': 'image/png', 'data': base64.b64encode(source.read_bytes()).decode()},
            {'type': 'text', 'text': PROMPTS[name]},
        ],
        'response_format': {'type': 'image', 'mime_type': 'image/png', 'image_size': '2K'},
        'generation_config': {'thinking_level': 'high'},
    }
    req = urllib.request.Request(
        'https://generativelanguage.googleapis.com/v1beta/interactions',
        data=json.dumps(body).encode(),
        headers={'Content-Type': 'application/json', 'x-goog-api-key': _key(), 'Api-Revision': '2026-05-20'},
    )
    reply = json.load(urllib.request.urlopen(req, timeout=900))
    images = [
        block['data']
        for step in reply.get('steps', [])
        if step.get('type') == 'model_output'
        for block in step.get('content', [])
        if block.get('type') == 'image' and block.get('data')
    ]
    size = Image.open(source).size
    Image.open(io.BytesIO(base64.b64decode(images[-1]))).convert('RGB').resize(size, Image.LANCZOS).save(target)
    print(f'{len(images)} image(s); usage {reply.get("usage")}')


if __name__ == '__main__':
    main()
