"""Ask Nano Banana 3 to redraw the character with her arms in an A-pose, everything else in place.

    python mesh-tools/pose_request.py

Writes assets/character-apose.png at the character's size. The rig is bound in this pose: the arms
and hands are split from it (parts_request.py, split 'apose'); every other part comes from
assets/character.png. Needs GEMINI_API_KEY with a paid-tier key.
"""
import base64, io, json, urllib.request
from pathlib import Path
from PIL import Image
from parts_request import _key

root = Path(__file__).resolve().parents[1]
source = root / 'assets/character.png'
target = root / 'assets/character-apose.png'

PROMPT = (
    'Redraw this exact image with ONE change: the character holds both arms out to the sides in an A-pose, for '
    '2D puppet rigging. Each arm is straight (elbow barely bent) and points down and outwards at about 45 degrees '
    'from the body (halfway between hanging down and a T-pose), so each hand ends at the height of the apron belt, '
    'far out to the side, with a wide gap of white between the arm and the body. The whole arm, the short rolled '
    'blue sleeve and the armpit are clearly visible and nothing of the arm overlaps the apron, the hair or the '
    'body. The sleeves turn with the arms; the blue shirt shows '
    'cleanly under each arm. Both hands are relaxed and open, fingers together, the palm facing the body side '
    'as in the original, each hand continuing the line of its forearm. Everything else stays pixel-identical: the '
    'same canvas, the same position and size of the head, face, hair, hairband, shoulders, shirt, apron, legs and '
    'shoes, the same art style, line weight and colours, on the same plain white background.'
)


def main():
    body = {
        'model': 'gemini-nano-banana-3',
        'input': [
            {'type': 'image', 'mime_type': 'image/png', 'data': base64.b64encode(source.read_bytes()).decode()},
            {'type': 'text', 'text': PROMPT},
        ],
        'response_format': {'type': 'image', 'mime_type': 'image/png', 'image_size': '2K', 'aspect_ratio': '3:4'},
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
