"""P3: safe-area motion and deterministic transitions at 30 fps."""
MOTIONS = ('static', 'zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'pan_up')
TRANSITIONS = ('cut', 'fade_black', 'fade_gold', 'dissolve')
OVERLAP = 12  # 0.4 seconds, fixed and exact at 30 fps


def motion_filter(w, h, frames, motion):
    if motion not in MOTIONS:
        raise ValueError('Animation inconnue.')
    if motion == 'static':
        return f'scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=0x101015,setsar=1'
    # Oversample the canvas for subpixel-smooth movement. Keep the entire
    # poster inside the visible frame even at maximum zoom and pan.
    cw, ch = w*2, h*2
    iw, ih = int(cw*.80)//2*2, int(ch*.80)//2*2
    t = f'on/{max(1,frames-1)}'
    ease = f'({t})*({t})*(3-2*({t}))'
    z = {'zoom_in':f'1+0.20*({ease})', 'zoom_out':f'1.20-0.20*({ease})'}.get(motion,'1.12')
    x, y = '(iw-iw/zoom)/2', '(ih-ih/zoom)/2'
    if motion == 'pan_left': x=f'(iw-iw/zoom)*(0.25+0.5*({ease}))'
    if motion == 'pan_right': x=f'(iw-iw/zoom)*(0.75-0.5*({ease}))'
    if motion == 'pan_up': y=f'(ih-ih/zoom)*(0.25+0.5*({ease}))'
    return (f'scale={iw}:{ih}:force_original_aspect_ratio=decrease:force_divisible_by=2,'
            f'pad={cw}:{ch}:(ow-iw)/2:(oh-ih)/2:color=0x101015,'
            f"zoompan=z='{z}':x='{x}':y='{y}':d={frames}:s={w}x{h}:fps=30,setsar=1")


def fade_filter(transition, frames, index, count):
    if transition not in ('fade_black', 'fade_gold'):
        return ''
    color = 'black' if transition == 'fade_black' else '0xC89B42'
    n = min(9, frames//3)
    # Adjacent scenes fade to and from the same colour, no time overlap.
    return (f',fade=t=in:s=0:n={n}:color={color}' if index else '') + (f',fade=t=out:s={frames-n}:n={n-1}:color={color}' if index < count-1 else '')


def total_frames(frame_counts, transition):
    if transition not in TRANSITIONS: raise ValueError('Transition inconnue.')
    return sum(frame_counts) - (OVERLAP*(len(frame_counts)-1) if transition == 'dissolve' else 0)


def dissolve_graph(frame_counts):
    # xfade offsets are relative to the cumulative timeline (not each clip).
    graph = [f'[{i}:v]settb=1/30,setpts=PTS-STARTPTS,fps=30,format=yuv420p[v{i}]' for i in range(len(frame_counts))]
    current, length = 'v0', frame_counts[0]
    for i, frames in enumerate(frame_counts[1:], 1):
        out = f'x{i}'
        graph.append(f'[{current}][v{i}]xfade=transition=fade:duration={OVERLAP/30:.6f}:offset={(length-OVERLAP)/30:.6f},fps=30,settb=1/30[{out}]')
        current, length = out, length+frames-OVERLAP
    return ';'.join(graph), current


def awena_filter(w, h, frames, motion, title_file, caption_file=None, video=False, stage_video=False):
    """Animate only the portrait; keep the two text zones fixed and readable."""
    stage = int(min(w,h)*(.88 if h>w else .52))//2*2
    if stage_video:
        vf=motion_filter(w,h,frames,"static")+",fps=30"
    else:
        vf = motion_filter(stage, stage, frames, "static" if video else motion).replace("0x101015", "black")
        if video: vf += ",fps=30"
        vf += f',pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black'
    vf += f',drawbox=x=iw*0.08:y=ih*0.10:w=iw*0.84:h=4:color=0xE5B94C:t=fill'
    # Drawtext reads literal text from fixed-name UTF-8 files (no filter injection).
    size = int(min(w,h)*.048)
    vf += f",drawtext=fontfile=font.ttf:textfile={title_file}:expansion=none:fontsize={size}:fontcolor=0xF3C66A:{('box=1:boxcolor=black@0.65:boxborderw=10:' if stage_video else '')}line_spacing=8:x=(w-tw)/2:y=h*{0.06 if stage_video else 0.14}"
    if caption_file:
        size = int(min(w,h)*.034)
        vf += f",drawtext=fontfile=font.ttf:textfile={caption_file}:expansion=none:fontsize={size}:fontcolor=white:{('box=1:boxcolor=black@0.65:boxborderw=10:' if stage_video else '')}line_spacing=8:x=(w-tw)/2:y=h*0.94-th"
    return vf
