"""Coast, crypt and frontier models, in EnemyIcon atlas order (cells 0–35)."""

def build_coast(index,walk,breath,attack,hit):
    f=axis(radians(-30))
    s=Z.cross(f)
    k=index
    a=attack
    stride=walk is not None
    t=walk or 0
    swing=cos(t) if stride else 0
    rise=(.1*sin(2*t) if stride else .045*breath)-.12*hit
    lunge=.32*a-.46*hit
    bone='e3cfab'
    ember='ff741d!'
    aqua='40f9fc!'
    coal='241d29'
    sides=(-1,1)

    def pt(x=0,y=0,z=0):
        return f*x+s*y+Z*z
    def oval(c,p,x,y=None,z=None):
        y=y or x
        z=z or x
        lathe(c,p,Z,[(z*h,x*r,y*r) for h,r in [(-1,.1),(-.63,.79),(0,1),(.64,.78),(1,.09)]],f,n=9)
    def taper(c,p,q,r,v=.008):
        u=q-p
        if u.length>.001:
            lathe(c,p,u,[(0,r,r),(u.length,v,v)],n=7)
    def tube(c,points,widths,ref=s,n=8):
        # Sweep one continuous skin over the path, keeping the ridge on top.
        rows=[]
        for i,p in enumerate(points):
            d=(points[min(len(points)-1,i+1)]-points[max(0,i-1)]).normalized()
            u=d.cross(ref).normalized()
            if u.length<.01:u=d.orthogonal().normalized()
            v=d.cross(u)
            rows.append([p+widths[i]*(u*cos(2*pi*j/n)+v*sin(2*pi*j/n)) for j in range(n)])
        solid(c,rows)
    def fin(c,p,q,r,w=.05):
        solid(c,[[v+Z*h for v in (p,q,r)] for h in (-w,w)],False)
    def eyes(p,w,light,d=.06):
        for i in sides:
            q=p+s*i*w
            oval(coal,q,d*1.13,d*1.48,d*1.37)
            oval(light,q+pt(d*.65,i*d*.42,0),d*.72,d*.96,d*.61)
    def claws(p,w=.055,col=bone):
        for j in (-1,0,1):
            taper(col,p+pt(.02,j*w*1.5),p+pt(.23-abs(j)*.055,j*w*1.97,-.056),w)
    def plume(p,v,w,c):
        tube(c,[p,p+v*.42,p+v*.73+Z*.08,p+v],[w,w*.78,w*.4,.008])
    def wings(root,c,mem,span,bat=False,fold=False):
        flap=.32*breath if not stride else .8*cos(t)
        flap+=.64*hit-.52*a
        for i in sides:
            p=root+s*i*.22
            elbow=p+pt(-.32,i*.48,.52+.23*flap)
            wrist=p+pt(-.37,i*(.68 if fold else .64*span),.48+.72*flap)
            tube(c,[p,elbow,wrist],[.22,.17,.11],Z)
            prev=p
            for j in range(5 if bat else 10):
                u=(j/(4 if bat else 9))
                q=p+pt(-1.41+.98*u,i*(.09+.88*u)*span,-.25+(.43+flap)*u)
                if fold:q=p+pt(-.56-.65*u,i*(.14+.25*u),-1.31+.61*u+.12*flap)
                if bat:
                    mid=(prev+q)*.5+Z*.115
                    fin(mem,wrist,prev,mid,.023)
                    fin(mem,wrist,mid,q,.023)
                    taper(c,wrist,q,.061)
                else:
                    base=p.lerp(wrist,.35+.65*u)
                    shaft=q-base
                    lathe(mem if j%3 else c,base,shaft,[(0,.09,.05),(.72*shaft.length,.18,.085),(shaft.length,.018,.013)],s,n=6)
                    taper(c,base,q,.029)
                prev=q
            if not bat:fin(c,p,wrist,q,.08)
            else:taper(bone,wrist,wrist+pt(.13,0,.24),.075)

    if k in (0,5):
        crab=k==0
        carapace='a43620' if crab else 'c2a793'
        jointcol='6b241f' if crab else '77545a'
        p=pt(-.16+lunge,0,1.01+rise)
        oval(jointcol,p,.99,.94,.51)
        oval(carapace,p+Z*.18,.99,1.04,.59 if crab else .83)
        for j in (-1,0,1):
            taper(jointcol,p+pt(-.23,j*.55,.58),p+pt(-.56,j*.68,.91),.17)
        for i in sides:
            for j in range(4):
                phase=t+(j+(i+1)/2)*pi
                foot=pt(.87-.62*j+(.24*cos(phase) if stride else 0),i*(1.52+.1*sin(j)),.07+(.28*max(0,sin(phase)) if stride else 0))
                hip=p+pt(.52-.34*j,.62*i,-.09)
                knee=hip+pt(.21-.14*j,.58*i,.42)
                tube(carapace,[hip,knee,foot.lerp(knee,.31),foot],[.21,.165,.11,.018],Z)
                oval(jointcol,knee,.148)
            if crab:
                elbow=p+pt(.67,i*1.19,.02)
                claw=elbow+pt(.65+.36*a,-i*.18,-.23+.34*a-.07*i*swing)
                tube(jointcol,[p,elbow,claw],[.24,.32,.23],Z)
                oval(carapace,claw,.52,.38,.4)
                for j in sides:
                    tube('7a2520',[claw,claw+pt(.45,0,j*(.25-.11*a)),claw+pt(.86,0,j*(.14-.12*a))],[.23,.16,.03])
            else:
                face=p+pt(1,0,-.18)
                oval(carapace,face,.48,.52,.34)
                tube(jointcol,[face+s*i*.28,face+pt(.75+.22*a,i*.48,.06),face+pt(1.22+.24*a,i*.1,-.2)],[.16,.135,.01])
        eyes(p+pt(.95 if crab else 1.4,0,.02),.25,aqua if crab else 'd40c5b!',.092)
        return

    if k in (3,19,21):
        robe={3:'164579',19:'304c86',21:'542760'}[k]
        light='c35dff!' if k==21 else aqua
        p=pt(lunge,0,2.63+.17*breath+rise+.13*swing)
        if k==3:
            oval(aqua,p-Z*.24,.46,.46,.75)
            for j in range(5):
                def arc(r,h,b):
                    return p+pt(r*cos(b),r*sin(b),h)
                b=j*pi*.4+.11*breath
                tube(robe if j%2==0 else '1ec7ce',[arc(.26,-1.63,b),arc(.68,-.81,b+.58),arc(.67,.05,b+1.3),arc(.46,.67,b+1.96),arc(.5,1.2,b+2.41)],[.02,.26,.2,.14,.01],Z)
            return
        oval(robe,p,.45,.72,.68)
        oval(robe,p+pt(.11,0,.57),.51,.48,.61)
        oval(coal,p+pt(.41,0,.52),.24,.37,.45)
        eyes(p+pt(.62,0,.55),.12,light)
        for j in range(-3,4):
            y=j*.18
            end=p+pt(-1.38-.55*cos(j)-.2*swing,y*1.61,-1.89+.37*sin(j+breath))
            tube(robe if j%2==0 else ('853e90' if k==21 else '438cc0'),[p+s*y,p+pt(-.21,y,-.67),end+pt(.71,.03,-.07),end],[.25,.37,.15,.009])
            if k==19:plume(end+Z*.21,pt(-.58,0,.22),.052,aqua)
        for i in sides:
            hand=p+pt(1.16+.52*a,i*(.81-.24*a),-.4+.37*a)
            tube(robe,[p,p+pt(.26,i*.71,-.38),hand],[.32,.24,.37],Z)
            claws(hand+f*.07,.055,light)
        if k==21:
            q=p+Z*.98
            rod(brass,q,q+Z*.17,.47)
            for j in range(8):
                v=axis(j*pi/4)
                taper(brass,q+v*.38,q+v*.54+Z*(.42+.11*cos(j*pi)),.115)
        return

    if k in (6,24,32,33,34):
        c,mem={6:('382443','713958'),24:('ededf0','9098ae'),32:('26233a','423855'),33:('67432b','be965e'),34:('51403d','837169')}[k]
        p=pt(lunge,0,(1.68 if k in (32,34) else 2.36)+rise+.14*swing)
        wings(p,c,mem,2.22,k==6,k in (32,34))
        oval(c,p,.57,.42,.65)
        head=p+pt(.51+.14*a,0,.44-.33*a)
        oval('b9787c' if k==34 else c,head,.37,.34,.34)
        eyes(head+f*.32,.16,ember if k==6 else 'ffb526',.043)
        if k==6:
            for i in sides:taper(mem,head+s*.17*i,head+pt(-.12,i*.52,.67),.19)
            claws(head+pt(.21,0,-.17))
        else:
            beak=coal if k in (32,34) else 'c08a31'
            tube(beak,[head+f*.17,head+f*.53,head+pt(.67,0,-.19)],[.18,.12,.016])
            for j in range(-2,3):taper(c,p+s*j*.081,p+pt(-1.25,j*.15,-.63),.145)
        for i in sides:
            claw=p+pt(.18+.6*a,.21*i,-.91-.11*i*swing)
            taper(hide,p-Z*.31,claw,.114,.055)
            claws(claw,.049)
        if k in (32,34):tube(hide,[pt(-.55,0,.06),pt(-.13,0,.66),pt(.75,0,.68)],[.28,.18,.083])
        return
    if k in (1,10,28,29,30,31):
        fur={1:'43363c',10:'342428',28:'cf7627',29:'242030',30:'906244',31:'b66828'}[k]
        rat=k==1
        cat=k in (28,29)
        p=pt(lunge*.64,0,(.76 if rat else 1.32)+rise)
        oval(fur,p,1.24,.56,.64)
        oval(fur,p+pt(-.67,0,.1),.75,.67,.72)
        oval(fur,p+pt(.73,0,.07),.62,.64,.78)
        for i in sides:
            for j in sides:
                phase=t+(i+j)*pi/2
                dx=.57*cos(phase) if stride else .14*i
                toe=pt(.94*j+dx+.29*a,.42*i,.145+(.45*max(0,sin(phase)) if stride else 0))
                root=p+pt(j*.72,.42*i,.12)
                elbow=root.lerp(toe,.54)-f*j*(.23 if j==1 else .34)
                ankle=elbow.lerp(toe,.61)-f*.15
                tube(fur,[root,elbow,ankle,toe],[.33,.21,.13,.11])
                oval(fur,toe+f*.08,.28,.19,.16)
                claws(toe+f*.25,.044)
        tail=p+pt(-1,0,.12)
        if rat:
            tube('a76466',[tail,tail+pt(-.82,0,-.08),tail+pt(-1.15,-.48,-.49),tail+pt(-.91,-.9,-.63),tail+pt(.35,-1.13,-.68+.14*breath)],[.135,.112,.09,.062,.019],Z)
        else:
            end=tail+pt(-1.25,-.21*swing,.82+.18*breath)
            tube(fur,[tail,tail+pt(-.58,0,.04),end,end+pt(.36,0,.45)],[.26,.38 if k==31 else .15,.16,.03])
            if k==28:oval('ff8e1c',end,.19)
        neck=p+pt(.91,0,.26)
        head=neck+pt(.58+.23*a,0,(-.5 if rat else .24 if k in (28,30) else -.27)-.1*a)
        tube(fur,[neck,head],[.59,.41])
        oval(fur,head,.47,.46,.52)
        muzzle=head+pt(.45,0,-.11)
        oval(fur,muzzle,.41,.31,.21)
        oval(coal,muzzle+pt(.32,0,.08),.115,.18,.085)
        oval('6d3032',muzzle-Z*.21,.33,.27,.13)
        jaw=muzzle-Z*(.3+.095*a)
        oval(fur,jaw,.32,.26,.094)
        for i in sides:
            q=head+s*i*.27+Z*.29
            if rat:oval('974f57',q,.116,.22,.23)
            else:taper(fur,q,q+pt(-.19,.11*i,.27 if cat else .52),.18)
            taper(bone,muzzle+pt(.14,.185*i,-.06),jaw+pt(.15,.19*i,.064),.073)
            taper(fur,head+pt(.28,i*.29,.16),head+pt(-.23,i*.53,-.39),.208)
        eyes(head+pt(.37,0,.115),.27,'7bd832!' if k==29 else ember,.064)
        if k in (10,28):
            for j in range(11):
                v=s*cos(j*.571)+Z*sin(j*.571)
                q=head+v*.38-f*.14
                plume(q,-f*(.94+.16*sin(j))+v*.52+Z*(.36+rise),.31,'a94d16' if k==28 else '64322b')
                plume(q+v*.14,-f*.85+v*.47+Z*.44,.091,ember)
            if k==10:
                for j in range(4):plume(p+pt(.51-j*.36,0,.57),pt(-.46,0,.55+rise),.144,ember)
        if k in (30,31):
            rod('782422',neck-f*.21,neck+f*.13,.676)
            rod(brass,neck+f*.09,neck+f*.17,.686)
            for i in sides:
                fin('942527',neck+s*i*.6,neck+s*i*.65-Z*.64,neck+pt(-1.24,i*.61,.37),.06)
                for j in range(3):oval(brass,neck+pt(0,.65*i,.21-j*.21),.068)
        return

    if k in (8,15,26):
        hidecol={8:'358885',15:'728539',26:'274670'}[k]
        gloss={8:'94d5bb',15:'bdd253',26:'338ed8'}[k]
        p=pt(lunge,0,2.17+rise+.11*swing)
        tail=[pt(-1.57,.41,.91+.21*breath),pt(-1.62,0,.38),pt(-.62,-.66,.31),pt(.49,-.58,.58),pt(.64,.16,.91),p+pt(-.44,0,-.45),p]
        tube(hidecol,tail,[.071,.21,.29,.37,.46,.5,.42])
        for i in sides:fin(gloss,tail[0],tail[1],tail[0]+pt(-.61,i*.71,.65),.077)
        if k!=8:
            head=p+pt(.62+.34*a,0,.74-.32*a)
            tube(hidecol,[p,p+pt(.17,0,.61),head],[.43,.49,.52])
            for j in range(6):
                q=p+pt(.21*j-.75,0,.51+.16*j)
                taper(gloss,q-Z*.41,q+pt(-.52,.14*swing,.33),.132)
            eyes(head+pt(.28,0,.18),.39,ember if k==15 else aqua,.076)
            for i in sides:
                jaw=head+pt(.9,0,i*(.23+.14*a)-.11)
                tube(hidecol,[head,jaw],[.39,.22])
                for j in range(4):
                    q=head.lerp(jaw,.38+j*.18)-s*.205
                    taper(bone,q,q-Z*.18*i,.047)
            for q in tail[2:]:oval(gloss,q-s*.35,.083)
            return
    if k==16:
        p=pt(lunge*.5,0,1.01+rise)
        oval('957234',p,1.04,1.14,.96)
        oval('c2995b',p+pt(.51,0,-.13),.72,.87,.77+.09*breath)
        head=p+pt(.48+.39*a,0,.53)
        oval('917438',head,.87,.93,.57)
        oval('462725',head+pt(.53,0,-.19),.39,.79,.09+.16*max(a,0))
        for i in sides:
            eye=head+pt(.25,i*.57,.37)
            oval('c29840',eye,.25)
            oval('e2a433',eye+pt(.19,.11*i,0),.135)
            block(black,eye+pt(.31,.14*i,0),f,Z,.024,.075,.031)
            for j in range(9):oval('c59137',p+pt(-.71+.17*j,i*.94,.33+.19*sin(j*2)),.11+.04*cos(j))
            for j in sides:
                foot=pt(j*.81+i*.33*swing,i*.86,.14+.35*max(0,i*swing))
                tube('97713a',[p+pt(j*.42,i*.59,0),foot+pt(-j*.5,.24*i,.33),foot],[.34,.26,.13])
                claws(foot,.081,'af823e')
        return
    # Shared bipeds. Change the proportions as well as the costume.
    giant=k in (4,11,14,22,25)
    pirate=k in (7,9,23)
    rocky=k in (22,25)
    c={2:'596567',4:'b19e8c',7:'556359',8:'80bdb6',9:'aa7958',11:'694830',12:'968282',13:'755341',
       14:'556045',17:'837259',18:'766562',20:bone,22:'695e59',23:'aa7655',25:'883d36',27:'534f64',35:'92703f'}[k]
    cloth={2:'2d2c39',4:'5a3740',7:'37414a',9:'80262a',11:'493124',12:'4a3841',13:'772f26',14:'42382c',
           17:'465336',18:'3b2d33',20:'812f2a',22:'403431',23:'353447',25:'593331',27:'423949',35:'65312b'}.get(k,c)
    hunched=k in (2,4,14,17,18,27)
    low=k in (12,13,23,27)
    hip=pt(lunge*.51,0,(1.03 if low else 1.47)+rise)
    chest=hip+pt((.48 if hunched else .13)+lunge*.57,0,.81 if hunched else 1.03)
    if k==8:
        hip=p
        chest=hip+pt(.05+.18*a,0,.89)
    girth=.78 if giant else .43
    if k!=8:
        for i in sides:
            leg=hip+s*i*girth*.55
            foot=pt(i*(.64*swing if stride else .45),i*(.49 if giant else .32),.165+(.43*max(0,i*sin(t)) if stride else 0))
            knee=(leg+foot)*.5+pt(.48 if low else .24,.21*i,.05)
            col=cloth if pirate else c
            tube(col,[leg,knee,foot],[.46 if giant else .21,.33 if giant else .14,.23 if giant else .106])
            oval(boot if pirate else c,foot+f*.115,.43 if giant else .31,.31 if giant else .18,.16)
            if giant or k in (12,18,27):claws(foot+f*.36,.08)
            if pirate or k==20:rod(boot,knee.lerp(foot,.15),foot,.177,.147)
            if k==11:
                for j in sides:taper(c,foot,foot+pt(.57,j*.45,-.09),.16)
        if not rocky:
            for j in range(10):
                v=axis(j*.6283)
                length=.94 if k in (7,9,17,35) else .32
                fin(cloth,hip+v*girth,hip+axis(j*.6283+.72)*girth,hip+v*(girth+.26)-Z*length*(1+.18*sin(5*j+.9)),.043)
    tube(cloth if pirate or k in (13,17,35) else c,[hip-Z*.18,hip,hip.lerp(chest,.45),chest,chest+Z*.23],[girth*.67,girth*.95,girth*.82,girth,girth*.59])
    if k==4:
        belly=hip+pt(.45,0,.41)
        oval(c,belly,1,.91,.88)
        oval('604239',belly+pt(.96,0,-.13),.072)
    if k==20:
        for j in range(4):
            q=chest-Z*.149*j
            tube(bone,[q-s*.4,q+pt(.36,-.28,-.08),q+pt(.46,0,-.13),q+pt(.36,.28,-.08),q+s*.4],[.056]*5,Z)
    if pirate or k in (12,13,17,20,35):
        rod(boot,hip+Z*.02,hip+Z*.19,girth+.036)
        block(brass,hip+pt(girth+.058,0,.1),s,Z,.124,.053,.104)
        rod(hide,chest+pt(.19,-.34,.19),hip+pt(.37,.29,.13),.077)
    neck=chest+pt(.11,0,.23)
    head=chest+pt(.45 if hunched else .22,0,.36 if hunched else .61)
    scale=1.25 if giant else 1
    tube(c,[chest,neck,head],[.23,.22,.22])
    oval(c,head,.33*scale,.32*scale,.394*scale)
    jaw=head+pt(.21*scale,0,-.18*scale)
    block(c,jaw,s,Z,.19*scale,.19*scale,.13*scale)
    oval(black,jaw+f*.179*scale,.036,.15*scale,.033 if pirate else .069)
    for i in sides:
        brow=head+pt(.28*scale,i*.12*scale,.09)
        taper(c,brow+s*i*.139+Z*.055,brow-s*i*.12,.093,.051)
        if k in (4,14,18,20,22,27):taper(bone,jaw+pt(.19,i*.13,-.04),jaw+pt(.235,i*.128,.095),.041)
    eyes(head+f*.297*scale,.142*scale,ember if k not in (2,7,8,20) else aqua,.061*scale)
    if k!=20:taper(c,head+pt(.31,0,.056),head+pt(.42*scale,0,-.094),.091)
    if k in (2,7,8,9,12,17):
        hair={2:'2b2629',7:'454b35',8:'21626b',9:'aaa092',12:'733936',17:'837a68'}[k]
        oval(hair,head+pt(-.13,0,.21),.32,.34,.28)
        for j in range(-3,4):
            plume(head+pt(-.18,j*.089,.14),pt(-1.06 if k==8 else -.48,j*.085,-.48-.21*cos(j+breath)),.137,hair)
        if k==9:
            for j in range(-2,3):plume(jaw+s*j*.082,pt(-.05,0,-.4-.13*cos(j)),.091,hair)
    if pirate or k==35:
        hat=head+Z*.25
        oval(boot,hat,.48,.47,.33)
        for j in range(3):
            v=axis(j*2*pi/3)
            tip=hat+v*.76
            fin(boot,hat,tip,hat+axis((j+1)*2*pi/3)*.76,.071)
            tube(hide,[tip,hat+axis((j+.5)*2*pi/3)*.43+Z*.19,hat+axis((j+1)*2*pi/3)*.76],[.061,.109,.061],Z)
        if k==23:plume(hat,pt(-.96,-.22,.49),.19,'822e2f')
        if k==35:
            rod('8b3026',neck,neck+Z*.19,.39)
            plume(neck,pt(-1.4,0,.15+.14*breath),.18,'89262c')
    if k in (13,17):
        oval(cloth,head+pt(-.16,0,.13),.45,.47,.55)
        for i in sides:
            tube(cloth,[head+Z*.6,head+pt(.18,i*.34,.36),neck+s*i*.41,chest+s*i*.61],[.16,.17,.21,.17])
        for j in range(7):plume(chest+pt(-.16,(j-3)*.13,.21),pt(-.56,(j-3)*.17,-1.45+.33*sin(j+breath)),.175,cloth)
    if k==20:
        lathe(iron,head,Z,[(.041,.43,.42),(.28,.36,.36),(.44,.19,.18),(.58,.034,.034)],f)
        rod(brass,head+Z*.045,head+Z*.095,.43)
    if k in (12,27):wings(chest-f*.24,cloth,c,1.67,k==27,True)
    if k==11:
        for j in range(-2,3):tube(c,[neck,head+pt(-.35,j*.21,.27),head+pt(-.5,j*.37,.83+.21*sin(j))],[.17,.13,.013])
        oval(ember,chest+f*.76,.14,.14,.3)
    if k in (14,27):
        for i in sides:tube(c,[head+s*i*.21,head+pt(-.16,i*.37,.32),head+pt(-.35,i*.51,.67)],[.14,.084,.01])
    for i in sides:
        shoulder=chest+s*i*girth
        front=i==-1
        hand=shoulder+pt(.58+.41*a-i*.24*swing,i*.31,-.94+.39*a)
        if giant:
            hand=shoulder+pt(.75+.57*a-i*.21*swing,.48*i,-1.34+.56*a)
        if k==11 or (k in (22,25) and front):hand=shoulder+pt(.66+.47*a,i*.84,.69-.59*a+.18*breath)
        if k in (8,18,2):hand=shoulder+pt(1+.47*a,i*.3,-.36+.21*a+.14*i*swing)
        if k in (13,17,35) and front:hand=shoulder+pt(.92+.27*a,-.19,.03+.28*a)
        if k==20:hand=shoulder+pt(.94+.24*a,.22*i,-.27 if not front else -.48)
        if k==9 and front:hand=shoulder+pt(1.14+.19*a,.1,.15*a)
        if k==23:hand=shoulder+pt(.68+.13*a+.39*i,-i*.43,-.02)
        elbow=(shoulder+hand)*.5+pt(-.29,.24*i,-.24)
        armcol=cloth if pirate or k in (13,17,35) else c
        w=.33 if giant else .17
        tube(armcol,[shoulder,elbow,elbow.lerp(hand,.38),hand],[w*1.24,w*.84,w,w*.64],Z)
        oval(c,hand,w*1.2)
        if rocky:
            for jointpos in [shoulder,elbow,hand]:
                for j in range(5):
                    q=jointpos+pt(.26*sin(j*2),.24*i,.24*cos(j*2))
                    if k==22:oval('8a7f70',q,.212)
                    else:taper('bc4130',q,q+pt(.19,.2*i,.49+.14*cos(j)),.146)
                    oval(ember if k==25 else 'c2ad86',q+f*.18,.036)
        if k in (2,11,14,18,27):claws(hand+f*w,.11 if giant else .057,c)
        if pirate or k in (13,17,20,35):
            rod(brass if k in (9,13) else hide,hand.lerp(elbow,.14),hand.lerp(elbow,.33),w*.99)
            oval(iron if k==20 else cloth,shoulder,.24)
        if front and k in (7,20):blade(hand,(f+Z*(.58-.63*a)).normalized(),1.21,.132)
        if k==20 and not front:
            u=(f+s*.22).normalized()
            rod(iron,hand,hand+u*.13,.85)
            rod('7f352b',hand+u*.13,hand+u*.17,.748)
            oval(brass,hand+u*.17,.23)
        if k==13 and front:
            oval(ember,hand+Z*.27,.169)
            for j in range(3):plume(hand+Z*.31,pt(.21*a,j*.11-.12,.51+.12*sin(j+breath)),.091,'fb6221')
        if k in (17,35) and front:
            top=hand+pt(.05+.3*a,0,1.4)
            rod(hide,hand-Z*(hand.z-.08),top,.07)
            if k==17:tube(hide,[top,top+pt(.26,0,.16),top+pt(.51,0,-.1),top+pt(.44,0,-.29)],[.115,.137,.088,.027])
            else:tube(iron,[top,top+pt(.57,0,-.04),top+pt(.96,0,-.22),top+pt(1.23,0,-.59)],[.14,.099,.063,.01])
        if front and k in (9,23):
            base=hand if k==9 else chest+pt(.66+.13*a,0,-.02)
            u=(f+Z*(.17-.15*a)).normalized()
            muzzle=base+u*(.86 if k==9 else 1.52)
            rod(hide,base-u*.48,base+u*.38,.121)
            rod(iron,base,muzzle,.091,.127)
            rod(brass,muzzle-u*.31,muzzle,.123,.155 if k==9 else .241)
            rod(black,muzzle,muzzle+u*.012,.116 if k==9 else .197)
            if a>.8:taper(ember,muzzle,muzzle+u*.31,.201)
