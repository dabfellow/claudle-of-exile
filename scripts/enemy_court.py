"""Court, harbour and map enemies. Cell numbers follow EnemyIcon.tsx."""

def build_court(index,walk,breath,attack,hit,planted=False):
    i=index
    f=axis(radians(-30))
    s=Z.cross(f)
    step=0 if walk is None else sin(walk)
    lift=cos(walk) if planted and walk is not None else step
    rise=0 if walk is None else .09*sin(2*walk)
    beat=.044*breath+rise
    cut=max(0,attack)
    load=max(0,-attack)
    lunge=.28*attack-.4*hit
    def p(x=0,y=0,z=0):return f*x+s*y+Z*z
    def orb(col,o,a,b=None,c=None):
        # Small facets on the rivets and jewellery keep the profiles readable.
        lathe(col,o,Z,[(sin(t)*(c or a),cos(t)*a,cos(t)*(b or a)) for t in (-1.56,-.87,0,.87,1.56)],f,n=9)
    def spike(col,o,t,r):
        lathe(col,o,t,[(0,r,r),(.27*t.length,.83*r,.83*r),(t.length,.006,.006)],n=7)
    def chain(col,pts,w):
        for j,(a,b) in enumerate(zip(pts,pts[1:])):
            rod(col,a,b,w[j],w[j+1])
    def ring(col,o,R,r,span=2*pi,angle=0):
        pts=[o+p(0,R*cos(angle+j*span/16),R*sin(angle+j*span/16)) for j in range(17)]
        chain(col,pts,[r]*17)
    def gem(col,o,size):
        lathe(col,o,Z,[(-size,0,0),(-.21*size,.45*size,.45*size),(.25*size,.44*size,.44*size),(size,0,0)],f,n=5)
    def flames(o):
        for j in (-1,0,1):
            a=o+p(.09*j,.07*j)
            chain('e84104!',[a,a+p(-.04,.02,.27),a+p(.11*breath-.18*j,.04,.51-.1*abs(j))],[.09,.076,.006])
        spike('ffb326!',o,Z*.42,.136)
    def skull(o,r):
        orb('c3b395',o,r,r*.86,1.08*r)
        block('a89676',o+p(.55,0,-.69)*r,f,Z,.39*r,.46*r,.39*r)
        for j in (-1,1):
            orb(black,o+p(.85,j*.39,.03)*r,.26*r,.28*r,.32*r)
            orb('ff9c33!',o+p(1.08,j*.39,.04)*r,.064*r)
            spike('eee3c7',o+p(.88,j*.31,-.8)*r,-Z*r*.54,.14*r)
        spike(boot,o+p(.99,0,-.55)*r,Z*.33*r,.13*r)
    gold='dbac61+';steel='90939f+';cloth='462036';pale='d7c8ad'
    sea='337281';ice='65c8ff!';void='c566ff!'
    # A wave jaw. Each crest rolls independently with the surge.
    if i==102:
        phase_w=walk if walk is not None else breath*.6
        for j in range(-5,6):
            pts=[]
            for k in range(14):
                t=k/13
                theta=pi*(1.46*t-.44)
                pts.append(p(lunge+.44*t+1.29*cos(theta)*-1+.61*attack*t,j*.23,
                             .17+(1.52-.021*j*j)*(1+sin(theta))+.12*t*sin(phase_w+j)+.18*cut))
            chain(['144c5b','187881','18626e'][j%3],pts,[.38-.203*k/13 for k in range(14)])
            chain('94e4e2', [v+p(-.06,0,.21) for v in pts[8:]], [.093,.092,.106,.135,.082,.01])
            spike('e1dbbb',pts[-1],p(.03,0,-.44+.02*abs(j)),.13)
            for k in range(3):
                orb('bdffff',pts[9+k]+p(-.29+.13*k,0,.43+.21*cos(phase_w+j*k)),.061)
            a=p(-1.7,j*.21,.17)
            chain('469999',[a,a+p(.76,0,.5),a+p(2,0,.24),a+p(3.1,0,.04)],[.06,.27,.19,.025])
        return
    if i in (100,108,110):
        # Stone ape, gilded vault guardian and long-legged monolith.
        metal=i==108
        tall=i==110
        rock=gold if metal else '78786a' if tall else '635e59'
        trim='835028+' if metal else '444834'
        o=p(lunge,0,(2 if tall else 1.6)+beat-.16*hit)
        core=o+p(.32,0,.76+.11*load)
        block(rock,core,f,Z,.67,.79,.92 if tall else .75)
        for j in (-1,1):
            shoulder=core+p(-.14,j*.92,.27)
            foot=p(j*(.29+.55*step),.61*j,.25+.5*max(0,-j*lift))
            knee=foot.lerp(o,.48)+p(.34,.24*j,.07)
            arm_end=p(.8+.18*step*j+(.87*attack if j<0 else 0),j*.98,
                      (.58 if not tall else 1.32)+(.88*abs(attack) if j<0 else 0)+.34*hit)
            elbow=arm_end.lerp(shoulder,.54)+p(-.41,.19*j,.05)
            for a,b in ((o+s*j*.42,knee),(knee,foot),(shoulder,elbow),(elbow,arm_end)):
                u=(b-a).normalized()
                rod(trim,a,b,.29)
                for k in range(3):
                    w=.39-.027*k if tall else .49-.024*k
                    lathe(rock,a.lerp(b,k*.31),u,[(0,w*.9,w*.9),(.085,w,w),(.29,w*.94,w*.94)],n=8)
                    if metal:rod(trim,a.lerp(b,k*.31),a.lerp(b,k*.31)+u*.045,w+.01)
            block(rock,foot+f*.14,f,Z,.49,.37,.24)
            block(rock,arm_end,f,Z,.4,.41,.39)
            for k in range(-1,3):
                block(rock,arm_end+p(.38,k*.195-.1,-.12),f,Z,.21,.089,.28)
            if not metal:
                for k in range(4):
                    orb('5e632e',shoulder+p(.15*k-.23,.26*j,.36+.038*cos(k)),.13)
        face=core+p(.52,0,.86 if tall else .23)
        if i==100:
            for j in range(-3,4):
                spike(rock,core+p(-.38,.25*j,.58),p(-.26,0,.83-abs(j)*.12),.34)
            skull(face+f*.27,.64)
        elif tall:
            block(rock,face,f,Z,.44,.49,.65)
            block(trim,face+f*.45,f,Z,.035,.4,.12)
            block(rock,face+f*.48,f,Z,.14,.11,.23)
            rod(trim,face+p(.48,-.31,-.39),face+p(.48,.31,-.39),.044)
            for j in (-1,1):rod(rock,face+p(.46,0,.09),face+p(.46,j*.43,.22),.13)
        else:
            hub=core+f*.8
            rod(trim,hub-f*.16,hub+f*.1,.736)
            ring(gold,hub+f*.11,.67,.075)
            for k in range(8):rod(gold,hub+f*.13,hub+p(.13,.64*cos(k*pi/4),.64*sin(k*pi/4)),.046)
            orb(gold,hub+f*.18,.19)
        return

    # Tunic, trim and headgear. Common proportions keep groups related even
    # when their loadouts, locomotion and reach differ.
    coat,accent,hat={
        78:('741c25',gold,'lion'),79:('25202d','553a4a','plague'),
        80:('684337',iron,'beard'),81:('41522a','798245','hood'),
        82:('56335f',gold,'bun'),83:('801c30',gold,'jester'),
        84:('74544a',iron,'bald'),85:('82332c',pale,'hood'),
        86:('473a32',brass,'bald'),87:('867059','ab4145','bald'),
        88:('641d2d',brass,'horns'),89:('ddd1c3','9d4733','veil'),
        90:('302733','8e2c2d','bald'),91:('842c36',gold,'captain'),
        92:('23324a',gold,'tricorn'),93:('ba8838',hide,'hood'),
        94:('523c33',brass,'miner'),95:('71322e','9a352c','bandana'),
        96:('4f5138',brass,'wolf'),97:('614335',iron,'braid'),
        98:('33313a','6d2836','bandana'),99:('212035',gold,'veil'),
        101:('e8e0dc',gold,'halo'),103:('9f1c1b',gold,'sun'),
        104:('6e1e2f','504950+','none'),105:('392e3c','ede0d8','wind'),
        106:('272333',gold,'mask'),107:('34234a','996bb6+','horns'),
        109:('612939','bda58d','skull'),111:('6190ac',ice,'storm'),
        112:('442041',gold,'wind'),113:('6c4a30',gold,'spire'),
        114:('343159','b8cbfb','moon'),115:('324768',steel,'frost')
    }[i]
    skin_t='768478' if i in (91,98) else '859fb7' if i in (107,111,115) else 'b78163' if i in (78,80,86,95,97) else 'd2a68b'
    bulky=i in (78,80,86,90,95,103,104,113,115)
    flying=i in (101,106,107,109,111,114)
    robe=i in (79,82,88,89,90,96,99,101,106,107,109,111,114)
    naked=i in (80,84,86,95,97,111)
    crouch=i in (84,96,107)
    height=1.04 if crouch else 1.82 if flying else 1.67 if bulky else 1.5
    bent=.66 if i in (79,81,87,91,98,105) else .28 if i in (78,84,85,92,94,104,112) else .065
    waist=p(lunge,.06*step,height+beat-.1*cut+(.12*breath if flying else 0))
    chest=waist+p(bent+.22*attack-.2*hit,0,1.1-.49*bent+.06*breath)
    head=chest+p(.12+.2*bent,0,.51)
    wide=.67 if bulky else .47
    armor=i in (78,103,104,113,115)
    body=skin_t if naked else accent if armor else coat
    if not flying:
        for j in (-1,1):
            foot=p(j*(.48+.47*step+.25*cut),j*.36,.16+.33*max(0,-j*lift))
            knee=joint(waist+s*.24*j,foot,f+.31*s*j,.84)
            if crouch:
                knee=p(.47,j*.56,.26)
                foot=p(-.5,j*.52,.18+.12*abs(step))
            leg='57483c' if naked else '302832'
            rod(leg,waist+s*.25*j,knee,.249,.18)
            rod(body if armor else boot,knee,foot,.207,.143)
            rod(accent,knee,knee.lerp(foot,.085),.213)
            orb(body if armor else boot,foot+f*.084,.302,.208,.158)
    if robe:
        length=height-(.48 if flying else .18)
        lathe(coat,waist-f*.07,Z,[(-length,.68,.72),(-length+.16,.65,.69),(-.4,.46,.52),(.09,.34,.41)],f,.108,24)
        rod(accent,waist+p(.315,0,.07),waist+p(.622,0,-length+.06),.056,.128)
    lathe(body,waist,chest-waist,[(0,.36,.38),(.32,.317,wide*.76),(.81,.45,wide*1.04),(1,.39,wide),((chest-waist).length+.095,.26,.29)],f,.027)
    rod(boot,waist,waist+Z*.18,.438)
    block(accent,waist+p(.436,0,.09),s,Z,.13,.044,.091)
    if i in (78,81,88,90,91,99,101,103,104,105,106,109,112,114,115):
        for j in range(7):
            r=(j-3)/3
            a=chest+p(-.24,r*wide,.031)
            b=waist+p(-.51,r*.61,-.11)
            c=waist+p(-1.22-.16*step-.34*attack,r*.84,-.75+.29*cos(j*2.7)+.15*breath)
            chain(coat,[a,b,c],[.18,.235,.021])
        rod(accent,chest-Z*.08,chest+Z*.08,.425)
    if hat!='none':
        rod(skin_t,chest,head,.208)
        if hat=='skull':skull(head,.34)
        else:
            face=accent if hat in ('mask','spire','sun','frost') else 'b98849' if hat=='lion' else skin_t
            orb(face,head,.316,.305,.391)
            orb(face,head+p(.125,0,-.165),.235,.235,.205)
            spike(face,head+p(.287,0,.02),p(.124,0,-.135),.086)
            for j in (-1,1):
                eye=head+p(.298,j*.123,.048)
                orb(black,eye,.042,.075,.042)
                orb(ice if i in (91,98,111,114,115) else 'ffa64b!' if i in (78,88,106,107) else 'd4cabe',eye+f*.043,.019,.036,.021)
                rod(boot,eye+p(.016,-j*.047,.032),eye+p(-.03,j*.088,.107),.03,.047)
        if hat in ('hood','veil','horns','halo','moon'):
            hood(head,f,coat,'mage')
        if hat in ('lion','beard','captain','wolf','frost','storm'):
            hair='d7d3bf' if hat in ('wolf','frost','storm') else '714020' if hat=='lion' else '66504a'
            for j in range(-3,4):
                spike(hair,head+p(.252-.022*abs(j),.068*j,-.149),p(.078,.034*j,-.58+.09*abs(j)),.112)
                if hat=='lion':spike(hair,head+p(-.09,.11*j,.15),p(-.38,.087*j,-.48),.21)
        if hat in ('wind','braid','storm','bun','bandana','veil','moon'):
            hair='d7d2d5' if i in (105,111,114) else '884433' if hat=='braid' else accent if hat=='bandana' else '332128'
            orb(hair,head+p(-.08,0,.23),.33,.32,.213)
            if hat=='bun':orb(hair,head+p(-.34,0,.33),.217)
            else:
                for k in range(5):
                    a=head+p(-.19,(k-2)*.117,.21)
                    chain(hair,[a,a+p(-.46,0,.17*cos(k)),a+p(-.96,.03*k,.2*sin(k+step)-.34)], [.115,.102,.012])
        if hat in ('tricorn','captain','plague','miner'):
            brim=coat if hat=='plague' else '352f32' if hat!='miner' else '70503b+'
            n=3 if hat in ('tricorn','captain') else 16
            lathe(brim,head,Z,[(.11,.665,.67),(.19,.66,.66),(.2,.367,.38),(.435,.264,.265)],f,n=n)
            rod(accent,head+Z*.23,head+Z*.27,.355)
            if hat=='plague':
                spike('493a38',head+f*.236,p(.64,0,-.31),.159)
                for j in (-1,1):orb('cd4d1a!',head+p(.32,.14*j,.04),.082)
            if hat=='miner':orb('ffcc56!',head+p(.43,0,.22),.109)
        if hat=='wolf':
            orb('61584e',head+Z*.35,.43,.371,.26)
            spike('736657',head+Z*.31,p(.62,0,-.12),.25)
            for j in (-1,1):spike('665c51',head+p(-.16,.26*j,.46),p(-.1,.1*j,.27),.149)
        if hat=='jester':
            for j in (-1,0,1):
                a=head+p(0,.17*j,.24)
                b=a+p(-.27,.4*j,.51)
                c=b+p(-.35,.31*j,-.32)
                chain(coat,[a,b,c],[.221,.111,.024]);orb(gold,c,.091)
        if hat in ('spire','frost','sun','halo','moon'):
            if hat=='spire':spike(gold,head+Z*.21,Z*.62,.357)
            elif hat=='moon':ring('c8dbff+',head+Z*.36,.31,.065,pi,pi)
            else:
                for j in range(11):
                    a=j*pi/10
                    d=p(0,cos(a),sin(a))
                    spike(accent,head-f*.14+d*.31,d*(.48 if i==103 else .27),.073)
                ring(accent,head-f*.14,.48,.041)
        if hat=='horns':
            for j in (-1,1):
                a=head+s*j*.275
                chain(accent,[a,a+p(-.13,.38*j,.22),a+p(.03,.48*j,.68)],[.132,.102,.008])
        if i==89:rod(pale,head+Z*.026,head+Z*.123,.338)
        if i==107:
            orb('160d23',head+Z*.88,.252);ring(void,head+Z*.88,.295,.031)
    # Icon-specific carried props and hand targets. Heavy weapons share a
    # single axis, so the second hand stays on the haft through the arc.
    if i==87:
        bell=chest+p(-.69,0,-.07)
        n=(Z+f*.37).normalized()
        lathe('96703c+',bell,n,[(-.9,.83,.83),(-.8,.84,.84),(-.54,.603,.603),(.44,.55,.55),(.76,.25,.25)])
        for z,r in ((-.76,.816),(.4,.57)):
            rod(gold,bell+n*z,bell+n*(z+.055),r)
        orb(brass,bell+n*.81,.134)
    if i in (106,111):
        for k in range(7):
            a=step+.16*breath+2*pi*k/7
            if i==106:gem('8945bf+',waist+p(1.47*cos(a),.57*cos(2*a),1.08+1.23*sin(a)),.32)
            else:
                pts=[p(1.06*cos(a+j*.43),1.06*sin(a+j*.43),.33+.04*k+.09*j) for j in range(10)]
                chain('98bcce',pts,[.008+.09*sin(pi*j/10) for j in range(10)])
    if i==90:
        rod('c7baab',chest-Z*.19,chest+Z*.12,.62)
    if i==95:
        barrel=head+p(.642,.18,.18+.18*attack)
        n=(f+Z*(.27+.27*attack)).normalized()
        lathe('79503b',barrel,n,[(-.57,.4,.4),(0,.534,.534),(.57,.4,.4)],n=13)
        for z in (-.51,0,.51):
            rod(steel,barrel+n*(z-.057),barrel+n*(z+.057),.548 if z==0 else .45)
        block('822e28',barrel-s*.49,f,Z,.267,.035,.22)
        for j in (-1,1):rod(pale,barrel+p(-.18,-.54,.146*j),barrel+p(.18,-.54,-.146*j),.032)
    if i==78:
        a=waist-f*.26
        chain('a16a32',[a,a+p(-1,0,-.43),a+p(-1.57,0,.16),a+p(-1.26,0,.47)],[.056,.051,.052,.116])
    paired=i in (78,80,81,93,94,104,115)
    mid=chest+p(.65+.25*attack,-.19,-.36+.65*load+.12*step)
    slope={78:76,80:64,81:-14,93:38,94:75,104:-32,115:-89}.get(i,0)
    if i==104:slope+=98*load+56*cut
    elif i==115:slope+=161*load+90*cut
    else:slope+=23*load+(-73 if slope>50 else -18)*cut
    direction=f*cos(radians(slope))+Z*sin(radians(slope))
    cross=s.cross(direction)
    if paired:
        tip=mid+direction*1.21
        if i in (78,104):blade(mid,direction,1.61,.197 if i==104 else .13)
        else:
            rod(boot,mid-direction*.95,tip,.077)
            if i==80:
                block(steel,tip,cross,direction,.392,.267,.236)
                block('ff933b!',tip+cross*.39,cross,direction,.034,.259,.223)
            if i in (81,93):
                spike(steel,tip-direction*.23,direction*.57,.153)
                if i==93:
                    ring(hide,mid-direction*.61,.36,.046)
                    for j in (-1,1):spike(steel,tip,direction*(-.26)+cross*(.17*j),.059)
            if i==94:
                for j in (-1,1):spike(steel,tip,cross*j*.68-direction*.15,.173)
            if i==115:
                for j in (-1,1):
                    a=tip+cross*j*.33
                    block('537fab+',a,cross,direction,.241,.094,.33)
                    rod(ice,a+cross*j*.21-direction*.4,a+cross*j*.21+direction*.4,.048)
    for j in (-1,1):
        shoulder=chest+s*wide*j
        if bulky or armor:orb(body,shoulder,.314,.302,.28)
        if armor:
            rod(accent,shoulder-Z*.16,shoulder-Z*.097,.312)
            if i==115:
                for k in range(4):spike(pale,shoulder+p(.11*k-.12,.1*j,0),p(-.12,.23*j,-.39),.13)
        hand=shoulder+p(.41+.35*cut-.28*step*j,.17*j,-.91+.09*j*step)
        if paired:hand=mid+direction*j*.23
        elif i in (101,106,107,111):
            hand=shoulder+p(.33+.65*cut,.89*j,.12+.39*load-.19*cut)
        elif i in (84,89):
            hand=chest+p(.65+.51*cut,.13*j,(-.86+.54*abs(attack)) if i==84 else .04)
        elif i==82:hand=waist+p(.12+.73*cut,.46*j,.24+.6*cut)
        elif i==95 and j==1:hand=barrel+p(.24,.25,-.33)
        elif i in (79,85,88,91,92,97,98,99,103,105,109,112,114) and j==-1:
            high=i in (85,97,99,103,109)
            hand=shoulder+p((.34 if high else .76)+.47*attack,-.21,
                            (.67 if high else -.31)+.54*load-.48*cut+.12*step)
        elif i in (83,86,90,96,113) and j==1:
            hand=shoulder+p(.93+.32*attack,.16,.12+.27*load)
        if i in (87,96):hand=shoulder+p(.43+.42*cut,.07*j,-.55+.48*load)
        elbow=joint(shoulder,hand,p(-.53,.66*j,-1),.735)
        sleeve=skin_t if naked else body
        rod(sleeve,shoulder,elbow,.235 if bulky else .19,.15)
        rod(sleeve if robe or armor else skin_t,elbow,hand,.179,.106)
        rod(accent,elbow.lerp(hand,.57),elbow.lerp(hand,.79),.161,.14)
        orb(boot if armor else skin_t,hand,.137,.12,.149)
        if j==1:
            if i==113:
                h=hand+p(.21,0,-.41)
                block(gold,h,s,Z,.674,.14,1.14)
                block('755331+',h+f*.15,s,Z,.57,.04,1)
                rod(gold,h+p(.19,0,-.94),h+p(.19,0,.94),.094)
                for k in (-1,0,1):spike(gold,h+p(0,.48*k,1),Z*(.72-.23*abs(k)),.218)
            if i==90:rod(skin_t,hand,hand+p(.29,0,.09),.053,.028)
            if i==86:
                pts=[hand+p(-1.54*t,.16*t,.44*sin(6*t)-.18*t) for t in [k/14 for k in range(15)]]
                chain(hide,pts,[.044-.002*k for k in range(15)])
            continue
        if i in (91,92,98,103,105,112):
            a=radians({91:-48,92:44,98:-29,103:65,105:-39,112:14}[i]+43*load-37*cut)
            d=f*cos(a)+Z*sin(a)
            blade(hand,d,1.21,.097 if i!=112 else .053)
            if i in (103,105):rod('ff6a13!' if i==103 else 'bf092a!',hand+d*.23,hand+d*1.23,.053,.009)
            if i==103:flames(hand+d*.75)
        if i==84:
            pts=[hand+p(0,.032*k,-.28*sin(pi*k/8)) for k in range(9)]
            chain(iron,pts,[.047]*9)
        if i==90:block(hide,hand,f,Z,.21,.128,.33)
        if i==97:orb('736663',hand+Z*.286,.351,.34,.276)
        if i==109:
            skull(hand+Z*.27,.227)
            spike('6bea5a!',hand+Z*.43,p(-.26,0,.39),.086)
        if i==99:
            lamp=hand-Z*.485
            rod(brass,hand,lamp,.025)
            block('ffb949!',lamp,s,Z,.147,.145,.216)
            for k in (-1,1):
                rod(brass,lamp+p(0,k*.16,-.23),lamp+p(0,k*.16,.23),.035)
                orb(gold,lamp+Z*k*.241,.23,.23,.079)
        if i in (79,85,88,111,114):
            d=(Z+f*(.02+.38*attack)).normalized()
            a=hand+d*(.42 if i==85 else 1.16)
            rod(hide,hand-d*(.25 if i==85 else 1.18),a,.061)
            if i in (85,88):flames(a)
            if i==79:orb(gold,a,.128)
            if i==111:
                for k in (-1,0,1):
                    b=a+s*.21*k
                    rod(steel,a,b,.052)
                    spike(ice,b,d*(.58-.08*abs(k)),.068)
            if i==114:
                ring(steel,a+Z*.27,.26,.055,1.37*pi,.81*pi)
                orb(ice,a+Z*.27,.095)
