"""Atlas cells 116–135. Executed with the same geometry helpers as the heroes."""
def build_frontier(index,walk,breath,attack,hit):
    f=axis(radians(-30));s=Z.cross(f)
    gait=0 if walk is None else cos(walk)
    step=0 if walk is None else sin(walk)
    bob=.05*breath+.08*abs(step)
    root=f*(.26*attack-.36*hit)
    bone='d2bfa2';fur='aa9f98';dark='302330';gold='c08a41+';blue='68e5ff!';fire='ff6b12!'
    def point(x,y,z):return root+f*x+s*y+Z*z
    def orb(c,p,a,b,h):ball(c,p,a,b,h,f)
    def arc(c,points,radii):
        for j in range(len(points)-1):rod(c,points[j],points[j+1],radii[j],radii[j+1])
    def limbs(p,q,r,c,radius):
        rod(c,p,q,radius,radius*.75);ball(c,q,radius*.76);rod(c,q,r,radius*.65,radius*.46)
    if index==116: # Firebrand, angular basalt plates split by hot seams
        for i in (-1,1):
            hip=point(-.74*i,0,1.42+bob)
            orb('332936',hip,.92,.55,.64)
            for j in (-1,1):
                stride=j*i*gait
                paw=point(-i*.91+.4*stride,j*.44,.19+.36*max(0,j*i*step))
                limbs(hip+s*.35*j,paw+Z*.62+f*.24*i,paw,'392834',.29)
                orb('241d29',paw,.35,.22,.18)
                for k in (-1,0,1):rod('86716b',paw+s*k*.115+f*.19,paw+s*k*.115+f*.42-Z*.09,.065,.006)
        skull=point(1.34+.23*attack,0,1.53+bob+.2*hit)
        orb('28212c',skull,.52,.5,.49)
        orb('443038',skull+f*.38-Z*.13,.44,.34,.23)
        rod(fire,skull+f*.15-Z*.29,skull+f*.78-Z*(.29+.13*attack),.084)
        for i in (-1,1):
            ball(fire,skull+s*i*.355+f*.34,.088)
            rod('271d29',skull+s*.3*i+Z*.27,skull+s*.51*i+Z*.67-f*.3,.19,.01)
        for j in range(9):
            p=point(1.2-.32*j,0,1.92+bob+.18*sin(j*.63))
            for i in (-1,1):
                q=p+s*.42*i
                rod('ff510b!',q,q-Z*.49-f*.24+s*.13*i,.054,.014)
                block('413440',q-f*.16,f,Z,.14,.126,.235)
            rod('e7460b!',p,p-f*.38+Z*(.46+.19*sin(j+breath)),.21,.012)
        arc('48272a',[point(-1,0,1.45),point(-1.7,0,1.7),point(-2.08,.2*gait,2.4),point(-2.57,.32*gait,2.28)],[.19,.24,.28,.015])
        return
    if index==117:
        p=point(0,0,1.05+bob-.24*attack)
        orb('716329',p,1.4,1.05,.91)
        for i in (-1,1):
            for j in (-1,1):
                paw=point(i*1.11+j*gait*.28,j*.91,.17+.25*max(0,step*i*j))
                limbs(p+f*i*.64,paw-f*.3+Z*.49+s*.32*j,paw,'847545',.4)
                for k in (-1,0,1):rod(bone,paw+s*k*.13,paw+f*.28+s*k*.17-Z*.11,.092,.009)
            eye=p+f*.97+s*i*.49+Z*.36
            ball('8b7624',eye,.31);ball(dark,eye+f*.2,.19);ball('4acdc6!',eye+f*.32,.09)
        for j in range(24):
            a=j*2.4;r=sqrt(j/26)
            ball(['ac852b','d9ab35','76602a'][j%3],p+f*(1.17*cos(a)*r)+s*(sin(a)*r)+Z*(.87*sqrt(1-r*r)),.16+.071*sin(j))
        orb('3c1422',p+f*1.17-Z*.07,.33,.81,.37)
        arc('b54c61',[p+f*1.34,p+f*1.58-Z*.25,p+f*(1.74+.61*attack)-Z*.67],[.22,.19,.07])
        return
    if index==118:
        p=point(0,0,1.19+bob-.15*attack)
        for j in range(5):
            q=p+f*(.63-.39*j)+Z*(.15*j)
            orb(bone if j%2 else '998578',q,.57,.65,.54)
            rod(bone,q+Z*.39,q+Z*.73-f*.15,.12,.01)
        for i in (-1,1):
            for j in range(4):
                a=p+f*(.55-.32*j)+s*.36*i
                knee=p+f*(1.31-.85*j)+s*1.17*i+Z*(.59+.27*sin(j))
                paw=point(1.89-1.18*j+.22*gait*i*(-1)**j,i*1.48,.08+.28*max(0,step*i*(-1)**j))
                arc('75655b',[a,knee,knee.lerp(paw,.62)+s*.21*i,paw],[.2,.21,.127,.01])
                rod(bone,a,knee,.145,.18)
                ball(blue,p+f*1.14+s*.19*i,.078)
                rod(bone,p+f*1.01+s*.29*i-Z*.13,p+f*(1.29+.36*attack)+s*.14*i-Z*.61,.133,.01)
        return
    if index==120:
        back=point(-.25,0,1.77+bob)
        orb(fur,back,1.38,.85,1.1)
        for i in (-1,1):
            for j in (-1,1):
                foot=point(i*.77+.39*gait*i*j,j*.51,.26+.38*max(0,step*i*j))
                rod('62575a',foot,foot+Z*1.55,.26,.41)
                orb('46353a',foot,.35,.31,.24)
                for k in range(7):
                    a=back+f*(k*.35-1.05)+s*j*.68+Z*.36
                    rod(fur if k%2 else bone,a,a-f*.29-Z*(1.09+.23*sin(k)),.27,.013)
        head=point(1.08,0,2.17+.22*attack+bob)
        orb('c1b4a4',head,.69,.73,.84)
        for i in (-1,1):
            ball(dark,head+f*.51+s*i*.42,.084)
            a=head+s*i*.41-Z*.33
            arc(bone,[a,a+f*.62-Z*.31,a+f*1.19-Z*.16,a+f*1.34+Z*.44],[.166,.138,.098,.01])
            rod(gold,a,a+f*.21-Z*.107,.187)
        arc(fur,[head+f*.44,head+f*.97-Z*.13,head+f*1.24+Z*.44,head+f*(1.34+.28*attack)+Z*.99],[.33,.25,.196,.134])
        return
    if index==121:
        p=point(0,0,1.75+bob+.17*step)
        orb('493451',p,1.32,.65,.84)
        for i in (-1,1):
            ball('eeaf41!',p+f*.96+s*.42*i+Z*.22,.089)
            for j in range(5):
                a=p+s*.47*i-f*.17*j
                rod('9d4864',a,a+s*i*(.96+.16*gait)-f*.79+Z*(j*.22-.46),.09,.009)
            for j in range(7):
                a=p+f*(1.29-.01*(j-3)**2)+s*((j-3)*.138)+Z*(.12*i)
                rod(bone,a,a-Z*i*.17+f*.04,.04,.002)
        arc('613454',[p-f,p-f*1.65+Z*.55+s*.35*gait,p-f*1.96+Z*1.25+s*.61*gait],[.45,.31,.18])
        for j in range(10):rod('ac4e77',p-f*1.96+Z*1.25+s*.61*gait,p-f*(2.63-.41*sin(.35*j))+Z*(.61+.17*j),.131,.01)
        arc('462739',[p+Z*.59,p+f*.65+Z*1.55,p+f*1.55+Z*1.36,p+f*1.72+Z*.75],[.06,.05,.044,.035])
        ball('ffd67a!',p+f*1.72+Z*.75,.17)
        return
    # A shared articulated base for the last atlas row, with a serpentine
    # lower body for Aune and a kneeling stance for the oath knight.
    k=index
    cloth={119:'35626a',122:'8391b6',123:'613b39',124:'283253',125:'dda53e',126:'372f39',
           127:'d5c4b3',128:'852d33',129:'803b37',130:'842732',131:'792534',
           132:'44638a',133:'4b4a32',134:'883235',135:'555337'}[k]
    robe=k in (122,126,127,128,132,133,134,135)
    metal=k in (124,129)
    big=k in (123,130,135)
    lean=.24+.21*attack-.26*hit+(.19 if k in (125,126,130,131,135) else 0)
    kneel=.53*(1-abs(step)) if k==124 else 0
    hips=point(0,0,1.72+bob-kneel-(.15 if big else 0))
    shoulder=hips+Z*1.02+f*lean
    head=shoulder+f*.08+Z*.48
    if k==119:
        spine=[hips]+[point(.42*sin(i*.92)-.118*i,.39*cos(i*.74+gait),.25+1.36*max(0,1-i/4)+.048*max(0,i-7)) for i in range(1,13)]
        arc('376071',spine,[.44-.024*j for j in range(13)])
        for i in (-1,1):rod('67a193',spine[-1],spine[-1]-f*.65+Z*.64+s*.4*i,.23,.02)
    else:
        for i in (-1,1):
            foot=point(i*(.34+.57*gait),i*(.33 if big else .24),.16+.36*max(0,step*i))
            if k==125 and i<0:foot+=f*1.42*max(attack,0)+Z*1.88*max(attack,0)
            knee=joint(hips+s*i*.23,foot,f+s*i*.33,.87)
            limbs(hips+s*i*.23,knee,foot,iron if metal else boot,.28 if big else .22)
            orb(iron if metal else boot,foot+f*.13,.36,.174,.152)
            if metal:ball(edge,knee,.222)
    lathe(iron if metal else cloth,hips,shoulder-hips,[(-.18,.36,.43),(.23,.28,.36),(.76,.38,.68 if big else .49),(1,.27,.45),(1.16,.22,.21)],f)
    lathe(hide,hips,Z,[(.045,.37,.45),(.21,.36,.44)],f)
    block(gold,hips+f*.37+Z*.12,s,Z,.111,.038,.095)
    if robe:
        lathe(cloth,hips,Z,[(-1.43,.7,.64),(-1.32,.68,.61),(-.42,.49,.48),(.03,.33,.41)],f,.084)
        rod(gold,hips+f*.395,hips+f*.78-Z*1.37,.034)
    if k not in (119,125,129):
        rows=[]
        for j in range(7):
            u=j/6
            rows.append([shoulder-f*(.19+u*(1.01+.2*step))+s*(v/5)*(.52+u*.31)
                         -Z*(u*(1.35 if not robe else 2.1)+.08*sin(v*3+j*.5)) for v in range(-5,6)])
        solid('232b48' if metal else cloth,rows,False)
    if metal:helmet(head,f)
    else:
        portrait(head,f,'exile' if big else 'mage')
        if k in (126,127,131,132,134):hood(head,f,cloth,'mage')
        else:
            hair='bcb7aa' if k in (122,130,135) else '26303d' if k==119 else '42282a'
            orb(hair,head-f*.12+Z*.19,.32,.325,.28)
            for j in range(9):
                a=head-f*.16+s*(j-4)*.068+Z*(.29-.022*(j-4)**2)
                rod(hair,a,a-f*(1.1 if k in (119,122) else .26)-Z*(.37+.14*sin(j+step)),.123,.015)
        if k in (123,128,130,132,133):
            rod('968782',head+f*.23-Z*.15,head+f*.32-Z*.73,.24,.037)
        if k in (119,135,134): 
            for i in (-1,1):ball(fire if k==134 else blue,head+f*.268+s*.09*i+Z*.033,.038)
    if k==123:
        block('40292b',head+Z*.34,f,Z,.56,.48,.088)
        rod('453038',head+Z*.32,head+Z*.65,.36,.25)
        rod('8b2b37',head+Z*.52,head+Z*.91-f*.71,.151,.014)
    if k==129:rod(cloth,head+Z*.5,head+Z*.77-f*.69,.16,.02)
    if k==133:
        orb(bone,head+f*.1+Z*.21,.38,.35,.31)
        for i in (-1,1):
            a=head+s*.23*i+Z*.33
            arc(hide,[a,a+s*.48*i+Z*.35,a+s*.84*i+Z*.83-f*.35],[.14,.09,.021])
            for j in range(3):
                q=a+(s*i+Z)*(.24+j*.17)
                rod(bone,q,q+Z*(.46-.07*j)+f*.17,.056,.006)
    for i in (-1,1):
        a=shoulder+s*i*(.61 if big else .48)
        hand=a+f*(.54-.45*i*gait)+Z*(-.76+.13*step)
        if i<0:hand+=f*(.43*attack)+Z*(.4*attack)
        if k in (122,124,129,130):hand=shoulder+f*(.87+.36*attack)+s*i*.23-Z*(.55-.4*attack)
        if k==128:hand=shoulder+Z*(.86+.26*attack)+s*.42*i+f*.25
        if k in (119,133,135):hand+=s*i*.41+Z*(.4+.25*i)
        elbow=joint(a,hand,s*i-f*.53-Z,.755)
        limbs(a,elbow,hand,iron if metal else skin if k in (122,125,130) else cloth,.195 if not big else .254)
        rod(iron if metal else hide,elbow.lerp(hand,.33),hand,.166,.122)
        ball(boot if metal else skin,hand,.143)
        if metal or big:
            orb(iron if metal else hide,a,.336,.3,.261)
            rod(gold,a+s*i*.25-Z*.083,a+s*i*.25+Z*.08,.075)
        if i>0:continue
        if k in (122,124,129,130):
            h=hand+s*.23
            angle={122:1.12,124:-1.53,129:.23,130:-.98}[k]-.73*attack
            u=f*cos(angle)+Z*sin(angle)
            if k==124:blade(h,u,1.36,.158)
            else:
                length=1.26 if k==130 else 1.86
                end=h+u*length
                rod(hide,h-u*1.22,end,.082)
                if k==130:
                    ball(iron,end,.345)
                    for j in range(8):
                        v=axis(j*pi/4)
                        rod(edge,end+v*.28,end+v*.57,.085,.009)
                else:rod('82b9d9+' if k==122 else edge,end-u*.33,end+u*.41,.155,.003)
        elif k==123:
            rod(iron,hand+Z*.25,hand-Z*1.26,.093)
            for j in (-1,1):
                arc(iron,[hand-Z*1.26,hand-Z*.98+f*j*.49,hand-Z*.55+f*j*.65],[.15,.12,.007])
        elif k==126:
            block('723d2a',hand,s,Z,.33,.143,.42)
            block(bone,hand+f*.04,s,Z,.31,.122,.373)
        elif k==127:
            q=hand-Z*.59+f*.42*attack
            rod(gold,hand,q,.023)
            orb(gold,q,.23,.23,.3)
        elif k==128:
            q=hand+s*.42
            block(gold,q,s,Z,.48,.11,.52)
            orb(bone,q+f*.14,.12,.2,.296)
        elif k in (131,132,134):
            q=hand+Z*(1.41 if k==132 else .78)
            rod(hide,hand-Z*(1.7 if k==132 else .21),q,.063)
            orb(gold,q,.215,.215,.23)
            for j in range(5):
                v=axis(j*1.256)
                rod(blue if k==132 else fire,q+v*.12,q+v*.27+Z*(.46+.17*cos(j+breath)),.118,.009)
