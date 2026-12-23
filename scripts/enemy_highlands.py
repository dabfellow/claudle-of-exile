"""Enemy atlas cells 36–77. Executed alongside the character mesh builders."""

def build_highlands(index,walk,breath,attack,hit):
    i=index
    f=axis(radians(-30))
    s=Z.cross(f)
    def pos(x=0,y=0,z=0):return f*x+s*y+Z*z
    stride=0 if walk is None else cos(walk)
    lift=0 if walk is None else sin(walk)
    wave=breath if walk is None else lift
    bob=.055*breath+.10*lift**2
    strike=max(0,attack)
    wind=max(0,-attack)
    base=pos(.28*attack-.31*hit,0,bob+.10*wind-.10*strike-.18*hit)
    gold='c88d3e+'
    steel='9ca2a8+'
    dark='424355+'
    ivory='e1d0ae'
    black='241c20'
    brown='624032'
    red='922731'
    ice='92e6ff!'
    fire='ff6422!'
    def oval(c,o,a,b=None,h=None):
        lathe(c,o,Z,[(z*(h or a),r*a,r*(b or a)) for z,r in
              [(-.99,.08),(-.73,.69),(-.35,.94),(0,1),(.35,.94),(.73,.69),(.99,.08)]],f,n=10)
    def chain(c,points,radii):
        for a,b,r,t in zip(points,points[1:],radii,radii[1:]):rod(c,a,b,r,t)
    def spike(c,a,b,r):rod(c,a,b,r,.009)
    def sheet(c,points,d=Z*.035):
        solid(c,[[p+d*k for p in points] for k in (0,1)],False)
    def eyes(o,r,color):
        for j in (-1,1):oval(color,o+pos(.84*r,j*.46*r,.09*r),r*.16,r*.17,r*.11)
    def gem(c,o,r):
        lathe(c,o,Z,[(-r*1.6,.01,.01),(-r*.25,r,r),(r*.58,r*.81,r*.81),(r*1.72,.01,.01)],f,n=6)
    def wings(o,c,m,span,shape=0):
        for j in (-1,1):
            flap=.5+.56*wave-.23*attack+.19*hit
            def wing(x,y,z):
                return o+pos(x,j*span*y*cos(flap),z+span*y*sin(flap))
            root=wing(0,0,0)
            tip=wing(.33,1,.48)
            front=wing(.17,.65,.57)
            back=wing(-.86,.79,-.03)
            edge=wing(-.94,.28,-.45)
            sheet(c,[root,front,tip,back,edge])
            chain(m,[root,front,tip],[.087,.046,.012])
            for end in (tip,back,edge):rod(m,root,end,.029,.012)
            if shape==1:
                for dx,dy in ((0,.71),(-.52,.38)):
                    center=wing(dx,dy,.16 if not dx else -.08)
                    oval(m,center,.22,.18,.13)
                    oval(ivory,center+Z*.05,.125,.12,.11)
            if shape==2:
                for k in range(4):
                    tip2=back.lerp(edge,k/4)+pos(-.26,0,-.31)
                    spike(m,front,tip2,.066)
                    sheet(c,[front,tip2,back.lerp(edge,(k+1)/4)])
    def feet(root,scale,coat,armored=False):
        for j in (-1,1):
            h=root+pos(0,.24*j,0)*scale
            foot=pos((.38 if walk is None else stride*.69)*j,.33*j,.14+max(0,j*lift)*.38)*scale
            knee=h.lerp(foot,.52)+f*(.22+.18*max(0,j*lift))*scale
            rod(coat,h,knee,.21*scale,.16*scale)
            rod(dark if armored else brown,knee,foot,.18*scale,.13*scale)
            oval(steel if armored else coat,knee,.177*scale)
            oval(dark if armored else black,foot+f*.078*scale,.307*scale,.164*scale,.14*scale)
    def face(o,c,hair,eye,scale=1,beard=False):
        oval(c,o,.285*scale,.26*scale,.36*scale)
        oval(hair,o+pos(-.064,0,.158)*scale,.294*scale,.27*scale,.242*scale)
        oval(c,o+pos(.274,0,-.03)*scale,.07*scale,.047*scale,.105*scale)
        eyes(o,.28*scale,eye)
        if beard:
            for j in (-1,0,1):
                a=o+pos(.198,j*.13,-.14)*scale
                spike(hair,a,a+pos(.09,0,-.43+.14*abs(j))*scale,.126*scale)
    def mantle(o,c,length,width):
        rows=[]
        for k in range(6):
            v=k/5
            rows.append([o+pos(-.16-v*(.42+.36*abs(stride)+.15*wave)-.1*cos(a*pi/2),
                a*(.044+width*v*.028),-length*v+.075*v*cos(a*2)+.09*v*wave) for a in range(-10,11)])
        for a,b in zip(rows,rows[1:]):
            for k in range(len(a)-1):sheet(c,[a[k],a[k+1],b[k+1],b[k]],f*.025)
    def weapon(kind,p,accent):
        ang=radians(58+53*wind-53*strike+7*stride+9*hit)
        u=f*cos(ang)+Z*sin(ang)
        v=s.cross(u)
        if kind=='blade':
            blade(p,u,1.32,.132)
        elif kind=='knives':blade(p,u,.87,.1)
        elif kind in ('axe','hammer','icehammer'):
            t=p+u*1.06
            rod(brown,p-u*.34,t+u*.24,.068)
            if kind=='axe':
                block(dark,t,v,u,.23,.114,.12)
                sheet(steel,[t-u*.19,t+u*.21,t+v*.55+u*.36,t+v*.61,t+v*.53-u*.43],s*.13)
            else:
                block(steel,t,v,u,.43,.25,.26)
                for j in (-1,1):block(ice if kind=='icehammer' else dark,t+v*.36*j,v,u,.065,.27,.28)
        elif kind=='bow':
            a=f*.17+Z
            hook=p-f*(.57+.32*wind-.37*strike)
            for j in (-1,1):
                end=p+a*j*1.03-f*.28
                chain(brown,[p,p+a*j*.64,end],[.065,.05,.023])
                rod(ivory,hook,end,.012)
            rod(steel,hook,p+f*.58,.023)
        elif kind=='orb':
            oval('c047ff!',p+Z*.26,.21+.06*strike)
            for k in range(5):
                a=k*pi*.4+wave
                gem('9553bb',p+pos(cos(a)*.31,sin(a)*.31,.26),.064)
        elif kind=='lantern':
            t=p-Z*.5
            rod(gold,p,t,.032)
            lathe('ffb52d!',t,Z,[(-.235,.156,.156),(.18,.178,.178)],n=6)
            for j in (-1,1):rod(gold,t+j*Z*.2,t+j*Z*.276,.216,.17)
            for k in range(5):
                d=axis(k*pi*.4)*.17
                rod(dark,t+d-Z*.21,t+d+Z*.21,.022)
        elif kind=='book':
            for j in (-1,1):
                t=p+s*j*.197
                block(brown,t,s,Z,.2,.074,.275)
                block(ivory,t+Z*.02-f*.034,s,Z,.176,.07,.25)
        elif kind=='scythe':
            a=(f*(.28+strike*.65)+Z).normalized()
            t=p+a*1.48
            rod(brown,p-a*1.28,t,.063)
            chain(steel,[t,t+f*.52,t+f*1.04-Z*.24,t+f*1.27-Z*.61],[.146,.155,.107,.009])
        elif kind=='spear':
            t=p+u*1.53
            rod(brown,p-u*1.28,t,.053)
            spike(steel,t,t+u*.37,.103)
    if i<=51 or i==63:
        # Fabric, trim, head dress, weapon, mantle.
        coat,trim,helm,kind,cape={
          36:(dark,steel,'visor','blade',red),37:('3d582c',brown,'hood','bow','41552d'),
          38:('d4bf93',gold,'bald','blade','ede0bf'),39:(dark,steel,'visor','standard',red),
          40:(dark,steel,'plume','spear',red),41:('453452',brown,'hood','knives','432f4e'),
          42:('a07153',brown,'band','axe',None),43:('735445',dark,'mask','hammer',None),
          44:('f1e4c7',gold,'mitre','bless',red),45:('513f39',brown,'hood','lantern',None),
          46:('782334',gold,'mitre','book',red),47:('454054',steel,'hood','scythe','393549'),
          48:(steel,gold,'hair','blade',red),49:('67406e',gold,'hair','orb','53305f'),
          50:('2a2931',dark,'crown','blade','292630'),51:('ede0bf',gold,'halo','bless','cdb58b'),
          63:('663b31',steel,'horn','axe',red)
        }[i]
        mounted=i==40
        plated=i in (36,38,39,40,48,50,63)
        robe=i in (44,45,46,47,49,51)
        hip=base+Z*(2.24 if mounted else 1.55 if not robe else 1.79)
        if mounted:
            horse=base+Z*1.73
            oval('cec9c1',horse,1.2,.51,.55)
            neck=horse+pos(1.27,0,.91)
            rod('dbd1c0',horse+f*.64,neck,.42,.268)
            oval('d2c9bf',neck+f*.22,.45,.236,.3)
            eyes(neck+f*.19,.276,black)
            for j in (-1,1):
                spike(brown,neck+s*j*.15,neck+s*j*.16+Z*.47,.11)
                rod(gold,horse+pos(.61,j*.46,0),neck+pos(.13,j*.22,0),.048)
                for end in (-1,1):
                    a=horse+pos(.79*end,.31*j,0)
                    k=a+pos(.32*j*stride,-.04*j,-.73+.34*(end==1))
                    toe=pos(.87*end+.53*j*stride,.38*j,.12+.72*(end==1)+.26*max(0,lift*j))
                    chain('c8bfb7',[a,k,toe],[.225,.13,.082])
                    oval(black,toe,.16,.134,.112)
                rod(dark,hip+s*j*.23,horse+pos(.25,j*.54,-.41),.16)
            spike('dad3c9',horse-f*.91,horse+pos(-1.91,.17,-.8),.24)
        elif i!=47:feet(hip,1,black,plated)
        top=hip+pos(.07+.19*attack-.21*hit,0,1.01+.024*breath)
        skull=top+pos(.083,0,.405)
        if cape:mantle(top,cape,2.3 if robe else 1.78,1.53)
        if robe:
            lathe(coat,hip,Z,[(-1.48,.688,.76),(-1.11,.55,.64),(-.36,.44,.5),(.09,.3,.36)],f,.105,24)
            for j in (-1,1):
                rod(trim,hip+pos(.26,.08*j,0),hip+pos(.653,j*.235,-1.48),.038,.053)
        else:
            lathe(coat,hip,Z,[(-.39,.415,.49),(.08,.29,.39)],f,.065)
        lathe(coat,hip,top-hip,[(0,.33,.39),(.35,.3,.36),(.8,.39,.55),(1,.34,.51),(1.12,.2,.22)],f)
        rod(brown,hip+Z*.09,hip+Z*.22,.403)
        block(gold,hip+pos(.393,0,.152),s,Z,.113,.038,.076)
        if i in (44,51,38,48,50):oval(gold,top+pos(.333,0,-.125),.09,.171,.173)
        if i==45:
            rod(brown,top+pos(-.54,-.48,-.17),top+pos(-.54,.48,-.17),.313)
            block(brown,hip+pos(-.43,0,.44),s,Z,.4,.23,.5)
        if helm in ('hood','visor','plume','mask','horn','crown'):
            shell=steel if helm in ('visor','plume','horn') else coat
            oval(shell,skull,.378,.355,.436)
            oval(black,skull+f*.245,.17,.254,.27 if helm=='hood' else .122)
            eyes(skull+f*.168,.28,ice if i==47 else fire if i==50 else ivory)
            if helm!='hood':
                rod(trim,skull+f*.423-Z*.21,skull+f*.399+Z*.149,.041)
                rod(trim,skull+Z*.10,skull+Z*.16,.365)
            if helm=='plume':spike(red,skull+Z*.46,skull-f*.76+Z*.27,.18)
            if helm=='horn':
                for j in (-1,1):
                    chain(ivory,[skull+s*j*.2,skull+s*j*.58+Z*.34,skull+s*j*.44+Z*.65],[.148,.112,.01])
            if helm=='crown':
                for k in range(7):
                    d=axis(k*pi*2/7)*.294
                    spike(steel,skull+d+Z*.19,skull+d*1.18+Z*.66,.09)
        else:
            hair='d9b46d' if i in (48,51) else 'e0d3c0' if i in (38,44) else '4b2d38'
            face(skull,'ba8267',hair,black,1,i in (38,44,42))
            if helm=='hair' or i==51:
                for j in range(-2,3):
                    chain(hair,[skull+pos(-.12,j*.098,.21),skull+pos(-.48,.15*j,-.13),skull+pos(-.83,.18*j,-.62+.07*wave)],[.14,.124,.012])
            if helm=='band':rod(red,skull+Z*.11,skull+Z*.25,.301)
            if helm=='mitre':rod(coat,skull+Z*.2,skull+Z*.75,.32,.092)
            if helm=='halo':
                t=skull-f*.265
                rod(gold,t,t-f*.045,.535)
                for k in range(12):
                    d=s*cos(pi*k/6)+Z*sin(pi*k/6)
                    spike(gold,t+d*.43,t+d*.76,.109)
        for j in (-1,1):
            shoulder=top+s*j*.497
            wrist=shoulder+pos(.55+.17*stride*j+.52*attack,-j*.14,-.69+.14*strike)
            if kind=='bless':wrist=shoulder+pos(.38+.52*strike,j*.65,.32+.13*wave)
            if kind in ('bow','book'):wrist=top+pos(.82 if j==1 else .28,j*.17,-.16)
            if i==36 and j==1:wrist=shoulder+pos(.84,-.17,-.35)
            elbow=joint(shoulder,wrist,s*j-Z*.93,.678)
            rod(coat,shoulder,elbow,.193,.155)
            rod(trim if plated else coat,elbow,wrist,.174,.125 if not robe else .272)
            oval(brown,wrist,.145)
            if plated:
                oval(trim,shoulder,.31,.28,.23)
                rod(gold if i in (38,48,50) else dark,shoulder-Z*.135,shoulder-Z*.18,.263)
            if j==-1 or kind=='knives':weapon(kind,wrist,trim)
            if i==36 and j==1:
                n=(f-s*.52).normalized()
                x=Z.cross(n)
                for col,w,depth in [(gold,1,.1),(red,.92,.18)]:
                    solid(col,[[wrist+n*(depth+d)+x*a*w+Z*b*w for a,b in [(0,-1.1),(.62,-.27),(.65,.71),(0,.9),(-.65,.71),(-.62,-.27)]] for d in (0,.076)],False)
                oval(gold,wrist+n*.27,.12,.218,.235)
                rod(gold,wrist+n*.275-Z*.64,wrist+n*.275+Z*.51,.042)
        if kind=='standard':
            root=hip+f*.24
            rod(gold,root-Z*1.12,root+Z*2.96,.055)
            sheet(red,[root+Z*2.87,root+Z*(2.54+.2*wave)-f*1.8,root+Z*1.48-f*2.05,root+Z*1.82],s*.04)
            oval(gold,root+Z*2.29-f*.56,.197,.057,.22)
        return

    if i in (52,54,55,56,57,58):
        body,fur,light={
          52:('c6cde1','eff1f6',ice),54:('bfc1cc','ded9ce','f7aa3c!'),
          55:('533832','886047','e8a735!'),56:('625754','81736a',fire),
          57:('d2c3a0','6edd43!', '91ff30!'),58:('b7a084','8d427d','ca58ff!')
        }[i]
        bones=i in (57,58)
        massive=i in (55,56)
        size=1.46 if massive else 1.04
        t=base+Z*(1.77 if massive or bones else 1.17)
        if bones:
            rod(body,t-f*1.12+Z*.36,t+f*.98+Z*.36,.111)
            for k in range(8):
                p=t+pos(-.63+k*.18,0,.37)
                for j in (-1,1):
                    chain(body,[p,p+pos(.04,.36*j,-.22),p+pos(.04,.34*j,-.56),p+pos(-.09,.06*j,-.73)],[.065,.053,.048,.03])
            if i==58:
                oval(brown,t+Z*.53,.55,.38,.37)
                for j in (-1,1):block(red,t+s*j*.41+Z*.27,f,Z,.48,.056,.39)
        else:
            oval(body,t,1.06*size,.42*size,.63*size)
            oval(body,t+f*.52, .63*size,.53*size,.74*size)
        for end in (-1,1):
            for j in (-1,1):
                a=t+pos(end*size*.71,j*size*.31,.08)
                step=end*j
                toe=pos(end*size*.79+stride*.43*step,.39*j*size,.135+.31*max(0,lift*step))
                if i==57 and end==1:toe+=Z*(1.17+.28*attack)+f*.55
                knee=a.lerp(toe,.42)+pos(.28*end,0,.08)
                ankle=knee.lerp(toe,.66)-f*.099
                w=.084 if bones else .36 if massive else .207
                chain(body,[a,knee,ankle,toe],[w*1.24,w,w*.76,w*.67])
                oval(body,knee,w*1.06)
                oval(black if bones else body,toe,.26,.177,.143)
                if i==56:rod(dark,a,knee,.39,.332)
        head=t+pos(1.45+.15*attack,0,.19-.25*strike)
        if bones:head+=Z*(1.04+.14*wave)
        if i==52:head+=Z*.51
        if i==54:head-=Z*.24
        neck=t+f*.7+Z*.18
        rod(body,neck,head,.16 if bones else .48*size,.14 if bones else .32*size)
        oval(body,head,.44*size,.39*size,.47*size)
        eyes(head,.428*size,light)
        for j in (-1,1):
            p=head+pos(-.11,.228*j,.28)*size
            spike(fur,p,p+pos(-.12,j*.13,.34)*size,.167*size)
        snout=head+pos(.356*size,0,-.18*size)
        oval(body,snout,.31*size,.25*size,.193*size)
        if i==55:
            chain(fur,[snout,snout+pos(.25,0,-.52),snout+pos(.19,0,-1),snout+pos(.49,0,-1.11+.11*wave)],[.224,.174,.13,.077])
            for j in (-1,1):
                a=snout+s*.323*j
                chain(ivory,[a,a+pos(.21,.24*j,-.39),a+pos(.63,.37*j,-.25),a+pos(.74,.35*j,.19)],[.131,.107,.077,.012])
        elif i==56:
            spike(ivory,snout+f*.12,snout+f*.58+Z*.94,.168)
            for k in range(3):
                t0=t+f*(.85-.59*k)
                rod(dark,t0-f*.28,t0+f*.28,.96,.91)
                rod(steel,t0-f*.27,t0-f*.216,.963)
        else:
            oval(black,snout+f*.25,.092,.13,.078)
            tip=snout-Z*(.19+.13*strike)
            rod(body,head-Z*.17,tip,.169,.117)
            for j in (-1,1):spike(ivory,snout+s*j*.156,snout+s*j*.156-Z*.24,.064)
        if i in (52,55,57,58):
            for j in (-1,1):
                for k in range(7):
                    p=neck.lerp(head,k/7)+Z*.12+s*j*(.145 if bones else .35)
                    spike(fur,p,p+pos(-.32,.17*j,-.39+.09*sin(wave+k)),.115 if bones else .19)
        if i==54:
            for k in range(11):
                a=k*.91
                oval('3b3645',t+pos(.92*cos(a),-.416,.32*sin(2*a)),.077,.035,.079)
        tail=t-f*(size*.82)
        chain(fur,[tail,tail+pos(-.43,0,.16),tail+pos(-.83,.29*wave,-.18),tail+pos(-1.03,.51*wave,-.56)],[.13,.18,.126,.016])
        return

    if i in (53,60,61,62,64,65,66,74):
        coat,trim,glow={
          53:('624333','906955','ecbc44!'),60:('718799','c6dce6',ice),
          61:('ad7a5a','553736',black),62:('bfc9db','657083',ice),
          64:('716f67','56632e','a0ef61!'),65:('966032+','dda94e+',fire),
          66:('392f33','de5114!',fire),74:('544533','455f2c','b2fa5e!')
        }[i]
        rock=i>=64
        hip=base+Z*1.46
        top=hip+pos(.23+.28*attack-.16*hit,0,1.19)
        feet(hip,1.12,coat,i==65)
        oval(coat,hip+Z*.32,.65,.76,.78)
        oval(coat,top,.72,1.04,.76)
        skull=top+pos(.56,0,.36 if i in (62,64,66,74) else .74)
        if i==53:
            oval(coat,skull,.46,.43,.485)
            oval(trim,skull+f*.347,.328,.253,.212)
            oval(black,skull+f*.6,.09,.13,.089)
            for j in (-1,1):oval(coat,skull+s*.35*j+Z*.32,.147)
        elif rock:
            block(coat,skull,f,Z,.374,.37,.42)
            block(trim,skull+f*.34+Z*.15,s,Z,.44,.118,.092)
            oval(glow,top+f*.66,.125,.29,.303)
            if i==65:
                for k in (-1,0,1):rod(dark,top+pos(.78,k*.135,-.23),top+pos(.78,k*.135,.23),.041)
        else:
            face(skull,coat,trim,glow,1.42,True)
            rod(brown,hip+Z*.04,hip+Z*.29,.759)
            oval(gold,hip+pos(.75,0,.16),.087,.19,.19)
        eyes(skull,.424,glow)
        for j in (-1,1):
            shoulder=top+s*j*.89
            fist=shoulder+pos(.54+.68*attack,.28*j,-1.26+1.12*strike)
            if i==53:fist+=Z*(1.79-1.47*strike)
            if i==61:fist=top+pos(.21+1.18*strike,j*.64,1.61-1.19*strike)
            if i==60 and j<0:fist+=Z*.99
            elbow=joint(shoulder,fist,s*j-f*.36-Z,.953)
            chain(coat,[shoulder,elbow,fist],[.494,.33,.391])
            oval(coat,shoulder,.49)
            oval(coat,fist,.426,.422,.47)
            if i==60 and j<0:weapon('icehammer',fist,trim)
            for k in range(-1,3):
                kn=fist+pos(.27,.143*(k-.5),-.09)
                oval(coat,kn,.164,.105,.268)
                if i in (53,62):spike(ivory,kn,kn+pos(.14,0,-.38),.066)
            if rock:
                for k,p in enumerate((shoulder,elbow,fist)):
                    block(coat,p,axis(.4*k),Z,.39,.419,.42)
                    rod(trim,p-Z*.17,p-Z*.084,.49)
                for k in range(4):
                    p=shoulder+pos(.1*k,j*.13*k,.23)
                    spike(trim,p,p+pos(-.13,.18*j,.46-.05*k),.16)
            if i in (53,60,62,74):
                for k in range(9):
                    p=shoulder+pos(.356*cos(k*1.7),.36*sin(k*1.7),.21-.073*k)
                    spike(trim if k%2 else coat,p,p+pos(.12,.12*j,-.56),.195)
            if i==74:
                p=top+s*.54*j
                for k in range(4):
                    branch=p+pos(-.23*k,j*.225*k,1.3+.28*sin(k))
                    spike(coat,p,branch,.13)
                    oval(trim,branch,.28,.213,.14)
        if i==61:oval('73675d',top+pos(.15+1.18*strike,0,2.07-1.19*strike),.7,1.02,.569)
        return

    if i in (59,67,72,73):
        c,m={59:('dedbd4','974154'),67:('aa3625','59212b'),72:('593625+','ce8533+'),73:('252332','ebae39')}[i]
        t=base+Z*((.68+.07*lift) if i==72 else (1.74+.21*wave))
        oval(c,t,.99,.46,.441)
        head=t+pos(.89+.2*attack,0,.12)
        if i==67:
            head+=Z*(.78-.61*strike)
            chain(c,[t,t+pos(.62,0,.37),head],[.42,.315,.215])
            chain(c,[t,t+pos(-1,0,-.29),t+pos(-1.59,.33*wave,-.81),t+pos(-1.93,.45,-.72),t+pos(-2.14,.62,-.29)],[.31,.241,.173,.113,.009])
        if i==73:
            for k in range(3):
                rod(m,t-f*(.34*k+.04),t-f*(.34*k+.187),.47-.036*k)
            spike(m,t-f*.79,t-f*1.62-Z*.62,.181)
        oval(c,head,.348,.395,.33)
        for j in (-1,1):
            oval('df5185!' if i==59 else fire,head+pos(.228,.26*j,.08),.096,.123,.12)
            spike(m,head+pos(-.06,.2*j,.17),head+pos(-.31,.46*j,.81),.083)
            for k in (-1,0,1):
                a=t+pos(k*.51,.29*j,-.16)
                knee=a+pos(.23*k,j*.43,.23)
                toe=knee+pos(.23*stride*j*(-1)**k,j*.17,-.678+.14*max(0,j*lift*(-1)**k))
                chain(c,[a,knee,toe],[.132,.083,.035])
        if i==72:
            oval(m,t,.965,.49,.49)
            chain(m,[head,head+pos(.64,0,.19),head+pos(.83,0,.79),head+pos(.68,0,1.06)],[.225,.152,.095,.012])
        else:wings(t+Z*.24,c if i!=73 else ivory,m,1.97,1 if i==59 else 2 if i==67 else 0)
        return

    if i in (68,70):
        c,m=('413653','8e6461') if i==68 else ('c63433','e7a187')
        t=base+Z*(1.69+.12*wave)
        oval(c,t,1.17,.638,.86)
        chain(c,[t-f*.61,t+pos(-1.24,.26*wave,-.23),t+pos(-1.87,.47*wave,-.35)],[.69,.423,.095])
        tip=t+pos(-1.87,.47*wave,-.35)
        sheet(c,[tip+f*.34,tip-f*.54+Z*.81,tip-f*.38,tip-f*.54-Z*.87],s*.134)
        for k in range(6):
            p=t+pos(.57-.28*k,0,.56)
            spike(c,p,p+pos(-.36,0,.79-.053*k),.139)
        jaw=t+pos(1.07,0,-.02)
        oval('421b2a',jaw,.227,.566,.62)
        for j in (-1,1):
            oval('ff9419!',t+pos(.74,j*.423,.51),.125)
            for k in range(-3,4):
                p=jaw+pos(.095,.159*k,j*(.51-.022*k*k+.16*strike))
                spike(ivory,p,p+pos(.098,0,-j*(.21+.089*(k%2))),.056)
            sheet(c,[t+s*j*.37,t+pos(-.25,j*.78,.27),t+pos(-.97,j*1.22,-.54)],Z*.099)
        if i==68:
            lure=jaw+pos(.39+.15*wave,0,1.07)
            chain(c,[t+Z*.59,t+pos(.38,0,1.42),t+pos(1.22,0,1.66),lure],[.139,.079,.056,.027])
            oval('ffcb36!',lure,.196)
        return

    if i==77:
        t=base+Z*(1.96+.2*wave)
        gem('8e38cd',t,.98)
        gem('e893ff!',t+f*.48,.58)
        for k in range(7):
            a=k*2*pi/7+wave*.39
            gem('542986',t+axis(a)*(1.01+.42*strike)+Z*(.5*sin(2*a)),.276)
        return
    if i==76:
        for k in range(22):
            a=k*.93+wave+attack
            radius=.22+.053*k
            p=base+pos(0,0,.43+.146*k)
            chain('71bede' if k%3 else 'c2e3ed',[p+axis(a)*radius,p+axis(a+.63)*radius+Z*.13,p+axis(a+1.31)*radius+Z*.23],[.118,.216,.047])
        return
    # Undertow, jellyfish and carnivorous bloom share curling radial limbs.
    c,m={69:('483949','bf7f79'),71:('9e61da','e2a4fc!'),75:('617234','b22d4c')}[i]
    t=base+Z*({69:1.71,71:2.61,75:1.35}[i]+.16*wave)
    oval(c,t,.773,.789,.709)
    if i==71:
        lathe(c,t,Z,[(-.15,1.23,1.23),(.35,1.14,1.14),(.76,.76,.76),(.96,.114,.114)],f,.05,24)
        rod(m,t-Z*.19,t-Z*.11,1.18)
    else:eyes(t,.8,fire)
    if i==75:
        oval('501626',t+f*.53+Z*.42,.61,.735,.583)
        for k in range(15):
            a=k*2*pi/15
            d=s*cos(a)+Z*sin(a)
            p=t+f*.77+Z*.42+d*.61
            spike(ivory,p,p-d*.27+f*.25,.072)
            spike(m,p-f*.33,p-f*.53+d*.83,.298)
    for j in range(10):
        a=2*pi*j/10
        pts=[]
        for k in range(9):
            u=k/8
            length=.46+u*(1.37 if i!=71 else .76)
            height=-u*(2.17 if i==71 else 1.26)+u**4*(.3 if i==71 else 1.27+.56*sin(j))
            pts.append(t+axis(a+.46*sin(5*u+wave+j))*length+Z*height+f*(.52*strike*u))
        chain(c,pts,[.192-.021*k for k in range(9)])
        for p in pts[2:7:2]:oval(m,p-Z*.084,.067)
