"""The two visuals below use the same live 390 CSS pixel browser captures checked by browser.cjs."""
from PIL import Image,ImageDraw,ImageFont
from workshop import HERE,OUT,PROJECT,REV,read,save,sha,MAP,SERVICES


def deliver():
    release=read(PROJECT/'build/mobile-web/current.json')['release']
    results=[read(OUT/f'browser-{w}.json') for w in (320,390,1280)]
    scene=read(MAP)['scene'];registered=read(HERE/'registration.json')
    assert registered['mapSha256']==sha(MAP) and registered['serviceSha256']==sha(SERVICES)
    for r in results:
        assert r['release']==f'/v/{release}/' and r['state']['registry']==scene['registrySha256']
        assert r['reload'] and not r['errors'] and not r['warnings']
        assert r['state']['flat'] and r['state']['active'] and r['liveStation']['badgeLeft']>291
    assert [q['frame'] for q in results[1]['poses']]==[0,1,2,3,5]
    assert read(OUT/'navigation-validated/nav-report.json')['status']=='pass'
    assert read(OUT/'playable-final/preview-qa.json')['status']=='pass'
    # Frame 4 reuses the resting pose, just as in the actual game atlas.
    captures={i:Image.open(OUT/f'forge-phase-{i}-390.png').convert('RGB') for i in (0,1,2,3,5)}
    captures[4]=captures[0]
    sequence=[captures[i].crop((31,280,321,510)) for i in range(6)]
    durations=[f['durationMs'] for f in scene['assets']['subject-smith-npc']['animation']['frames']]
    sequence[0].save(OUT/'forge-work-cycle.webp',save_all=True,append_images=sequence[1:],duration=durations,loop=0,lossless=True,method=6)
    assert Image.open(OUT/'forge-work-cycle.webp').n_frames==6
    sheet=Image.new('RGB',(822,384),'#f0e6d5');draw=ImageDraw.Draw(sheet)
    font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',21)
    panels=[
        ('广场盘龙',Image.open(OUT/'dragon-390.png').crop((0,177,390,504))),
        ('炉前打铁',captures[2].crop((0,225,390,552))),
    ]
    for i,(caption,frame) in enumerate(panels):
        x=14+i*404;draw.text((x,9),caption,font=font,fill='#493426');sheet.paste(frame,(x,45))
    sheet.save(OUT/'phone-preview.jpg',quality=96,subsampling=0)
    nav=read(OUT/'navigation.json')
    save(OUT/'summary.json',dict(revision=REV,release=release,registration=registered['mapSha256'],
        phoneScreens=[320,390,1280],physicalPhone=False,paidTrips=[r['paidTrip'] for r in results],
        newGroundBlockCells=nav['changedCells'],walkableDragonSamples=nav['diskSamples'],
        nativeWalks=len(nav['routes']),connectedStandCells=nav['connectedStandCells'],
        observedStrikePose=2,animationMs=durations,fieldActionRadius=read(MAP)['plazaTravel']['radius']))
    print('Verified the two artwork changes in release',release,'and saved the two phone details and live pose loop.')


if __name__=='__main__':deliver()
