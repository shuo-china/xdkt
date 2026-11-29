"""Bake the forest animals' authored sizes into Spine coordinates, in foot-origin space."""
from copy import deepcopy


ART_SCALE = {'deer': 1.35, 'sheep': 1.375}


def scaled(value, factor):
    result = round(value * factor, 10)
    return int(result) if result == int(result) else result


def resize_rig(original, factor):
    rig = deepcopy(original)

    def resize_fields(record, names):
        for name in names:
            if name in record:
                record[name] = scaled(record[name], factor)

    resize_fields(rig['skeleton'], ('x', 'y', 'width', 'height'))
    for bone in rig['bones']:
        resize_fields(bone, ('x', 'y', 'length'))
    for attachment in rig['skins'][0]['attachments']['frame'].values():
        resize_fields(attachment, ('x', 'y', 'width', 'height'))
        if attachment['type'] == 'mesh':
            vertices = attachment['vertices']
            # The antler strike uses Spine weighted vertices. Only the two local
            # coordinates in each influence change; bone indices and weights do not.
            index = 0
            for _ in range(len(attachment['uvs']) // 2):
                influences = vertices[index]
                index += 1
                for _ in range(influences):
                    vertices[index + 1] = scaled(vertices[index + 1], factor)
                    vertices[index + 2] = scaled(vertices[index + 2], factor)
                    index += 4
            if index != len(vertices):
                raise ValueError('Unexpected weighted mesh layout')
    for animation in rig['animations'].values():
        for timelines in animation.get('bones', {}).values():
            for key in timelines.get('translate', []):
                resize_fields(key, ('x', 'y'))
    return rig
