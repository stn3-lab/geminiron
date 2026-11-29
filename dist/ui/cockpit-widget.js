"use strict";var GeminIronCockpitBundle=(()=>{var Rt=Object.defineProperty;var Re=Object.getOwnPropertyDescriptor;var Pe=Object.getOwnPropertyNames;var ze=Object.prototype.hasOwnProperty;var Ae=(n,t)=>{for(var e in t)Rt(n,e,{get:t[e],enumerable:!0})},Fe=(n,t,e,i)=>{if(t&&typeof t=="object"||typeof t=="function")for(let r of Pe(t))!ze.call(n,r)&&r!==e&&Rt(n,r,{get:()=>t[r],enumerable:!(i=Re(t,r))||i.enumerable});return n};var Ne=n=>Fe(Rt({},"__esModule",{value:!0}),n);var un={};Ae(un,{GeminIronCockpitElement:()=>mt,HttpCockpitAdapter:()=>ft,registerCockpitElement:()=>Qt,withWidgetEvents:()=>He});function G(n){return n.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}function Pt(n,t,e){return n+(t-n)*e}function ie(n){return n-Math.floor(n)}function zt(n,t){let e=Math.floor(n),i=Math.floor(t),r=n-e,o=t-i;r=r*r*(3-2*r),o=o*o*(3-2*o);let s=D(e,i),a=D(e+1,i),c=D(e,i+1),d=D(e+1,i+1);return s+(a-s)*r+(c-s)*o+(s-a-c+d)*r*o}function D(n,t){let e=Math.sin(n*12.9898+t*78.233)*43758.5453;return e-Math.floor(e)}function Nt(n,t){let e=Math.PI*(3-Math.sqrt(5)),i=1-2*(n+.5)/t,r=Math.sqrt(1-i*i),o=n*e;return[r*Math.cos(o),i,r*Math.sin(o)]}function Ie(n,t){return Math.atan2(Math.sin(n-t),Math.cos(n-t))}function Y(n,t,e,i,r){let o=Math.sin(t),s=Math.cos(t),a=Math.sin(n),c=Math.cos(n);return(d,f,m)=>{let p=d*c+m*a,g=-d*a+m*c,b=f*s-g*o,h=f*o+g*s;return[e+p*r,i-b*r,h]}}function ne(n,t,e,i){if(!i){let o=Math.round((e?1-n:n)*255);return`rgba(${o},${o},${o},${t})`}let r=o=>Math.round(e?o*(1-n):o+(255-o)*n);return`rgba(${r(i.r)},${r(i.g)},${r(i.b)},${t})`}function re(n,t,e,i=.3,r){for(let o of t){let s=o.a??1,a=Math.min(1,Math.max(0,o.white));n.fillStyle=ne(a,s,e,r),n.beginPath(),n.arc(o.x,o.y,o.r,0,Math.PI*2),n.fill()}}function oe(n,t,e,i){for(let r of t){let o=r.a??1,s=Math.min(1,Math.max(0,r.white));n.strokeStyle=ne(s,o,e,i),n.lineWidth=r.w,n.beginPath(),n.moveTo(r.x1,r.y1),n.lineTo(r.x2,r.y2),n.stroke()}}function J(n,t,e=.3){let i=[];for(let r of n)(r.a??1)<.02||(r.r=Math.max(e,r.r),i.push(r));return i.sort((r,o)=>r.z-o.z),{dots:i,lines:t.filter(r=>(r.a??1)>=.02)}}function vt(n,t,e,i){t.lines.length&&oe(n,t.lines,e,i),re(n,t.dots,e,.3,i)}function X(n,t){return(n/300)**t}var qe=[["latRings","lonDensity"],["rings","lonDensity"],["lanes","segs"]],De=["orbitN","ghostN","nodeN","strandN","signals"],Be=["iconD"],Ge=["rBase","rDepth","rActive","rDot","ghostR","partR","partRDepth","nodeR","nodeRDepth"];function Ve(n,t){let e={...n},i=new Set,r=Math.sqrt(t);for(let[o,s]of qe){let a=e[o],c=e[s];a!=null&&c!=null&&!i.has(o)&&!i.has(s)&&(e[o]=Math.max(2,Math.round(a*r)),e[s]=Math.max(2,Math.round(c*r)),i.add(o),i.add(s))}for(let o of De){let s=e[o];s!=null&&s!==0&&!i.has(o)&&(e[o]=Math.max(1,Math.round(s*t)))}for(let o of Be){let s=e[o];s!=null&&(e[o]=Math.max(.02,s*t))}return e}function Je(n,t){let e={...n};for(let i of Ge){let r=e[i];r!=null&&(e[i]=r*t)}return e.rSizeMul=(e.rSizeMul??1)*t,e}var je={globe:{latRings:17,lonDensity:44,rBase:.6,rDepth:1.7,rBoost:1,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},orbits:{orbitN:12,ghostN:40,ghostR:.9,ghostA:.5,particles:3,partR:1.2,partRDepth:1.6,rsPow:.6,rMin:.3},rubik:{latRings:15,lonDensity:40,moveCount:14,rBase:.6,rDepth:1.7,rActive:.3,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},wave:{rings:15,lonDensity:40,rBase:.6,rDepth:1.7,rsPow:.6,rMin:.3},web:{nodeN:30,thr:.72,signals:5,nodeR:1.4,nodeRDepth:1.8,lineW:.8,rsPow:.6,rMin:.3},braid:{strandN:52,turns:3,ghostN:150,rBase:1.2,rDepth:1.8,rsPow:.6,rMin:.3},ribbon:{lanes:5,segs:88,ghostN:150,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},ring:{lanes:5,segs:88,ghostN:0,faceOn:1,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},morph:{rDot:.021,iconD:1,rMin:.25}},Ke=(n,t,e)=>{let i=n/2,r=n/2,o=n/2*.76,s=Y(t*.4,.3,i,r,1),a=X(n,e.rsPow??.6),c=[],d=e.ghostN??150;for(let p=0;p<d;p++){let g=Nt(p,d),[b,h,u]=s(g[0]*o,g[1]*o,g[2]*o),y=(u/o+1)/2;c.push({x:b,y:h,z:u,r:.8*a,white:.78,a:.1+.22*y})}let f=e.strandN??52,m=e.turns??3;for(let p=0;p<3;p++){let g=p/3*2*Math.PI;for(let b=0;b<f;b++){let h=(ie(b/f+t*.045)*2-1)*.96,u=Math.sqrt(Math.max(0,1-h*h)),y=Math.min(1,(1-Math.abs(h))/.1),k=h*Math.PI*m+g,x=1+.075*Math.sin(h*Math.PI*m*2+g*2+t*.8),S=u*o*x,[w,L,M]=s(Math.cos(k)*S,h*o*x,Math.sin(k)*S),T=(M/o+1)/2;c.push({x:w,y:L,z:M,r:((e.rBase??1.2)+(e.rDepth??1.8)*T)*a,white:.55-.45*T,a:y*(.45+.55*T)})}}return J(c,[],e.rMin)};function Ue(n,t,e,i){let r=2*t*e+i,o=n%r,s=new Array(t).fill(0),a=-1;if(o<2*t*e){let c=Math.floor(o/e),d=(o-c*e)/e,m=1-(1-Math.min(1,d/.7))**3;if(c<t){for(let p=0;p<c;p++)s[p]=1;s[c]=m,a=c}else{let p=2*t-1-c;for(let g=0;g<p;g++)s[g]=1;s[p]=1-m,a=p}}return{amount:s,active:a}}function We(n,t,e){let[i,r,o]=n,s=!1;for(let a=0;a<t.length;a++){if(e.amount[a]<=0)continue;let c=t[a],d=c.axis===0?i:c.axis===1?r:o;if(d<c.lo||d>=c.hi)continue;a===e.active&&(s=!0);let f=c.ang*e.amount[a],m=Math.cos(f),p=Math.sin(f);if(c.axis===0){let g=r*m-o*p;o=r*p+o*m,r=g}else if(c.axis===1){let g=i*m+o*p;o=-i*p+o*m,i=g}else{let g=i*m-r*p;r=i*p+r*m,i=g}}return[i,r,o,s]}function Ye(n){let t=[];for(let e=0;e<n;e++){let i=Math.min(2,Math.floor(D(e,2.3)*3)),r=-1+.5*Math.min(3,Math.floor(D(e,5.9)*4)),o=D(e,7.7)<.5?1:-1;t.push({axis:i,lo:r,hi:r+.5,ang:o*Math.PI/2})}return t}var Xe=(n,t,e)=>{let r=n/2,o=n/2,s=n/2*.82,a=.4+.06*Math.sin(t*.35),c=Y(t*.5,a,r,o,s),d=t*(.5+(1.7-.5)*(e.scanMul??1)),f=X(n,e.rsPow??.6),m=e.dimBase??1,p=[],g=e.latRings??17,b=e.lonDensity??44;for(let h=0;h<=g;h++){let u=-Math.PI/2+h/g*Math.PI,y=Math.cos(u),k=Math.sin(u),x=Math.max(1,Math.round(Math.abs(y)*b));for(let S=0;S<x;S++){let w=S/x*2*Math.PI,[L,M,T]=c(y*Math.cos(w),k,y*Math.sin(w)),_=(T+1)/2,R=Ie(w+t*.5,d),H=Math.exp(-(R*R)/.18)*Math.max(0,T);p.push({x:L,y:M,z:T,r:((e.rBase??.6)+(e.rDepth??1.7)*_+(e.rBoost??1)*H)*f,white:(e.inkFar??.62)-(e.inkSpan??.54)*_,a:m+(1-m)*Math.min(1,H)})}}return J(p,[],e.rMin)},Qe=(n,t,e)=>{let i=n/2,r=n/2,o=n/2*.82,s=Y(t*.55,.35+.1*Math.sin(t*.9),i,r,o),a=X(n,e.rsPow??.6),c=e.moveCount??14,d=Ye(c),f=Ue(t,c,.42,1.2),m=[],p=e.latRings??15,g=e.lonDensity??40;for(let b=0;b<=p;b++){let h=-Math.PI/2+b/p*Math.PI,u=Math.cos(h),y=Math.sin(h),k=Math.max(1,Math.round(Math.abs(u)*g));for(let x=0;x<k;x++){let S=x/k*2*Math.PI,[w,L,M,T]=We([u*Math.cos(S),y,u*Math.sin(S)],d,f),[_,R,H]=s(w,L,M),O=(H+1)/2;m.push({x:_,y:R,z:H,r:((e.rBase??.6)+(e.rDepth??1.7)*O+(T?e.rActive??.3:0))*a,white:(e.inkFar??.62)-(e.inkSpan??.54)*O-(T?.14:0)})}}return J(m,[],e.rMin)},Ze=(n,t,e)=>{let i=n/2,r=n/2,o=n/2*.874,s=Y(t*.18,.38,i,r,1),a=X(n,e.rsPow??.6),c=[],d=e.rings??15,f=e.lonDensity??40;for(let m=0;m<=d;m++){let p=-Math.PI/2+m/d*Math.PI,g=Math.cos(p),b=Math.sin(p),h=.62*Math.sin(t*2.1-m*.52)+.38*Math.sin(t*1.27+m*.83),u=o*(.88+.105*h),y=Math.max(1,Math.round(Math.abs(g)*f));for(let k=0;k<y;k++){let x=k/y*2*Math.PI,[S,w,L]=s(g*Math.cos(x)*u,b*u,g*Math.sin(x)*u),M=(L/o+1)/2,T=Math.max(0,h);c.push({x:S,y:w,z:L,r:((e.rBase??.6)+(e.rDepth??1.7)*M)*(1+.4*T)*a,white:.66-.56*M-.1*T})}}return J(c,[],e.rMin)};function ti(n){return n*n*(3-2*n)}function se(n){let t=n.length,e=[],i=0;for(let r=0;r<t;r++){let o=n[r],s=n[(r+1)%t],a=Math.hypot(s[0]-o[0],s[1]-o[1]);e.push(a),i+=a}return r=>{let o=r*i,s=0;for(;o>e[s]&&s<t-1;)o-=e[s],s++;let a=n[s],c=n[(s+1)%t],d=e[s]?Math.min(1,o/e[s]):0;return[a[0]+(c[0]-a[0])*d,a[1]+(c[1]-a[1])*d]}}var ei=n=>{let t=-Math.PI/2+n*2*Math.PI;return[Math.cos(t)*.24,Math.sin(t)*.24]},ii=se([[0,-.26],[.24,.16],[-.24,.16]]),ni=se([[0,-.2],[.2,-.2],[.2,.2],[-.2,.2],[-.2,-.2]]),At=[ei,ii,ni];function ri(n){return Math.max(6,Math.round(34*n))}var Ft=1.4,ae=.9,bt=Ft+ae,oi=(n,t,e)=>{let i=At.length,r=t%(bt*i),o=e.shape!=null&&e.shape>=0&&e.shape<i?Math.floor(e.shape):-1,s=o>=0?o:Math.floor(r/bt),a=o>=0?t%bt:r-s*bt,c=o>=0?0:a>Ft?ti((a-Ft)/ae):0,d=e.spread??1,f=At[s],m=o>=0?f:At[(s+1)%i],p=160,g=[];for(let M=0;M<p;M++){let T=M/p,_=f(T),R=m(T);g.push([(_[0]+(R[0]-_[0])*c)*d,(_[1]+(R[1]-_[1])*c)*d])}let b=[],h=0;for(let M=0;M<p;M++){let T=g[M],_=g[(M+1)%p],R=Math.hypot(_[0]-T[0],_[1]-T[1]);b.push(R),h+=R}let u=ri(e.iconD??1),y=(e.rDot??.021)*1.35*d,k=1+.02*Math.sin(a*3.1),x=[],S=n/2,w=0,L=0;for(let M=0;M<u;M++){let T=M/u*h;for(;L+b[w]<T&&w<p-1;)L+=b[w],w++;let _=g[w],R=g[(w+1)%p],H=b[w]?Math.min(1,(T-L)/b[w]):0,O=(_[0]+(R[0]-_[0])*H)*k,I=(_[1]+(R[1]-_[1])*H)*k;x.push({x:S+O*n,y:S+I*n,z:0,r:Math.max(.35,y*n),white:.1})}return J(x,[],e.rMin)},si=(n,t,e)=>{let i=n/2,r=n/2,o=n/2*.82,s=Y(t*.12,.3,i,r,1),a=X(n,e.rsPow??.6),c=[],d=e.orbitN??12,f=e.ghostN??40,m=e.particles??3;for(let p=0;p<d;p++){let g=D(p,1.7),b=D(p,5.2),h=D(p,8.9),u=o*(.45+.52*g),y=g*2*Math.PI,k=Math.acos(2*b-1),x=Math.sin(k)*Math.cos(y),S=Math.cos(k),w=Math.sin(k)*Math.sin(y),L=-S,M=x,T=0,_=Math.max(1e-6,Math.sqrt(L*L+M*M));L/=_,M/=_;let R=S*T-w*M,H=w*L-x*T,O=x*M-S*L,I=(.25+.55*h)*(h>.5?1:-1);for(let A=0;A<f;A++){let $=A/f*2*Math.PI,[z,V,tt]=s((L*Math.cos($)+R*Math.sin($))*u,(M*Math.cos($)+H*Math.sin($))*u,(T*Math.cos($)+O*Math.sin($))*u),W=(tt/u+1)/2;c.push({x:z,y:V,z:tt,r:(e.ghostR??.9)*a,white:.72,a:(e.ghostA??.5)*(.4+.6*W)})}for(let A=0;A<m;A++){let $=t*I+A/m*2*Math.PI+b*6,[z,V,tt]=s((L*Math.cos($)+R*Math.sin($))*u,(M*Math.cos($)+H*Math.sin($))*u,(T*Math.cos($)+O*Math.sin($))*u),W=(tt/u+1)/2;c.push({x:z,y:V,z:tt,r:((e.partR??1.2)+(e.partRDepth??1.6)*W)*a,white:.3-.22*W})}}return J(c,[],e.rMin)},te=(n,t,e)=>{let i=n/2,r=n/2,o=n/2*.78,s=e.spin??1,a=.3,c=Y(t*.1*s,a,i,r,1),d=X(n,e.rsPow??.6),f=[],m=e.ghostN??150;for(let O=0;O<m;O++){let I=Nt(O,m),[A,$,z]=c(I[0]*o,I[1]*o,I[2]*o),V=(z/o+1)/2;f.push({x:A,y:$,z,r:.8*d,white:.78,a:.1+.22*V})}let p=t*.24*s,g=e.faceOn?-a:.55+.3*Math.sin(t*.18)*s,b=Math.cos(p),h=0,u=Math.sin(p),y=-u*Math.sin(g),k=Math.cos(g),x=b*Math.sin(g),S=h*x-u*k,w=u*y-b*x,L=b*k-h*y,M=.23*(e.wobMul??1),T=e.faceOn?o/(1+.85*M):o,_=e.lanes??5,R=e.segs??88,H=Math.max(1,Math.round(_*(e.bandMul??1)));for(let O=0;O<H;O++){let I=(O-(H-1)/2)*.075,A=Math.abs(O-(H-1)/2)/Math.max(1,(H-1)/2);for(let $=0;$<R;$++){let z=$/R*2*Math.PI,V=(.16*Math.sin(z*3-t*1.7+O*.22)+.07*Math.sin(z*5+t*1.1))*(e.wobMul??1),tt=e.faceOn?1+V:1,W=e.faceOn?I:I+V,Et=b*Math.cos(z)+y*Math.sin(z)+S*W,Lt=h*Math.cos(z)+k*Math.sin(z)+w*W,_t=u*Math.cos(z)+x*Math.sin(z)+L*W,Ht=Math.sqrt(Et*Et+Lt*Lt+_t*_t),$t=T*tt,[$e,Oe,Zt]=c(Et/Ht*$t,Lt/Ht*$t,_t/Ht*$t),Ot=(Zt/o+1)/2;f.push({x:$e,y:Oe,z:Zt,r:((e.rBase??1.1)+(e.rDepth??1.7)*Ot)*(1-.25*A)*d,white:.52-.44*Ot+.18*A,a:.4+.6*Ot})}}return J(f,[],e.rMin)},ai=(n,t,e)=>{let i=n/2,r=n/2,o=n/2*.8*(e.spread??1),s=Y(t*.12,.32,i,r,o),a=X(n,e.rsPow??.6),c=e.nodeN??30,d=e.thr??.72,f=e.nodeR??1.4,m=e.nodeRDepth??1.8,p=[];for(let u=0;u<c;u++){let y=Nt(u,c),k=y[0]+.3*(zt(u*.31+9,t*.24)-.5)*2,x=y[1]+.3*(zt(u*.53+27,t*.21)-.5)*2,S=y[2]+.3*(zt(u*.77+55,t*.27)-.5)*2,w=Math.sqrt(k*k+x*x+S*S);p.push([k/w,x/w,S/w])}let g=[],b=[];for(let u=0;u<c;u++)for(let y=u+1;y<c;y++){let k=p[u][0]-p[y][0],x=p[u][1]-p[y][1],S=p[u][2]-p[y][2],w=Math.sqrt(k*k+x*x+S*S);if(w>=d)continue;let[L,M,T]=s(p[u][0],p[u][1],p[u][2]),[_,R,H]=s(p[y][0],p[y][1],p[y][2]),O=((T+H)/2+1)/2;g.push({x1:L,y1:M,x2:_,y2:R,white:.42,a:(1-w/d)*(.3+.55*O),w:Math.max(.6,(e.lineW??.8)*a)})}for(let u=0;u<c;u++){let[y,k,x]=s(p[u][0],p[u][1],p[u][2]),S=(x+1)/2,w=1+.25*Math.sin(t*1.4+u*2.7);b.push({x:y,y:k,z:x,r:(f+m*S)*w*a,white:.55-.45*S})}let h=e.signals??5;for(let u=0;u<h;u++){let y=Math.floor(t*.55+u*7.31),k=Math.floor(D(y,u*3.1+1.7)*c),x=Math.floor(D(y,u*5.7+4.2)*c);if(k===x)continue;let S=ie(t*.55+u*7.31),w=Pt(p[k][0],p[x][0],S),L=Pt(p[k][1],p[x][1],S),M=Pt(p[k][2],p[x][2],S),T=Math.max(1e-6,Math.sqrt(w*w+L*L+M*M)),[_,R,H]=s(w/T,L/T,M/T),O=(H+1)/2;b.push({x:_,y:R,z:H,r:(f*1.5+m*O)*a,white:.05,a:.5+.5*O})}return J(b,g,e.rMin)},lt={orbits:si,globe:Xe,rubik:Qe,wave:Ze,web:ai,braid:Ke,ribbon:te,ring:te,morph:oi},li=Object.fromEntries(Object.entries(lt).map(([n,t])=>[n,(e,i,r,o,s)=>vt(e,t(i,r,s),o)])),le={working:"orbits",searching:"globe",solving:"rubik",listening:"wave",connecting:"web",weaving:"braid",composing:"ribbon",breathing:"ring",shaping:"morph"},ci={orbits:{64:{speed:1.885,count:1,size:1},32:{speed:2.9072,count:.4251,size:1.6849},20:{speed:3.9,count:.238,size:2.4}},globe:{64:{speed:2.015,count:.42,size:1.15,extra:{scanMul:4.08,dimBase:.45}},32:{speed:2.3803,count:.1839,size:1.4769,extra:{scanMul:4.2301,dimBase:.45}},20:{speed:2.665,count:.105,size:1.75,extra:{scanMul:4.335,dimBase:.45}}},rubik:{64:{speed:1.82,count:.35,size:1.05},32:{speed:1.8964,count:.1537,size:1.4951},20:{speed:1.95,count:.088,size:1.9}},wave:{64:{speed:4.388,count:.341,size:1},32:{speed:4.1512,count:.169,size:1.3232},20:{speed:3.998,count:.105,size:1.6}},web:{64:{speed:3.315,count:1.35,size:.95},32:{speed:5.0104,count:.4942,size:1.2571},20:{speed:6.63,count:.25,size:1.52}},braid:{64:{speed:1.625,count:.5,size:1},32:{speed:2.2234,count:.2056,size:1.2011},20:{speed:2.75,count:.1125,size:1.36}},ribbon:{64:{speed:2.34,count:.25,size:.85,extra:{spin:0,bandMul:3.9,wobMul:1}},32:{speed:2.7776,count:.0969,size:.9766,extra:{spin:0,bandMul:4.49,wobMul:1}},20:{speed:3.12,count:.051,size:1.073,extra:{spin:0,bandMul:4.94,wobMul:1}}},ring:{64:{speed:3.24,count:.25,size:.956,extra:{spin:0,bandMul:3.627,wobMul:.368}},32:{speed:3.5517,count:.0678,size:1.31,extra:{spin:0,bandMul:3.8265,wobMul:.4751}},20:{speed:3.78,count:.028,size:1.622,extra:{spin:0,bandMul:3.968,wobMul:.565}}},morph:{64:{speed:2.405,count:.702,size:.395,extra:{spread:1.45}},32:{speed:2.2057,count:.5937,size:.6916,extra:{spread:1.45}},20:{speed:2.08,count:.53,size:1.011,extra:{spread:1.45}}}},ee=new Map;function It(n,t){let e=`${n}-${t}`,i=ee.get(e);if(i)return i;let r=le[n],o=ci[r][t],s={...je[r]};o.count!==1&&(s=Ve(s,o.count)),o.size!==1&&(s=Je(s,o.size)),o.extra&&(s={...s,...o.extra});let a={mode:r,speed:o.speed,opts:s};return ee.set(e,a),a}var he={agy:"#7C6BFF",claude:"#D97757",codex:"#10A37F"},di={deepseek:"#4D8EFF",google:"#7C6BFF",openai:"#10A37F",anthropic:"#D97757"},ce="#F59E0B",pi="#EF4444",gi=["queued","thinking","executing","verifying","slow_warn","stalled","failed","completed"],ui={queued:{library:"breathing",speed:.55},thinking:{library:"searching",speed:1},executing:{library:"working",speed:1},verifying:{library:"connecting",speed:1},slow_warn:{library:"listening",speed:.45},stalled:{library:"breathing",speed:.22},failed:{library:"solving",speed:.5},completed:{library:"shaping",speed:.65}},hi={slow_warn:ce,stalled:ce,failed:pi},de=new Map;function qt(n){let t=de.get(n);if(t)return t;let e=n.replace("#",""),i=Number.parseInt(e.length===3?e.split("").map(o=>o+o).join(""):e,16),r={r:i>>16&255,g:i>>8&255,b:i&255};return de.set(n,r),r}function fi(n,t,e){let i=hi[n];if(i)return qt(i);let r=e?di[e]:void 0;return qt(r??he[t])}function mi(n){return n>=48?64:32}function dt(n){let t=n.trim().toLowerCase().replace(/[\s-]+/g,"_");return gi.includes(t)?t:t==="running"||t==="working"||t==="active"||t==="edit"?"executing":t==="queued"||t==="pending"||t==="starting"||t==="idle"?"queued":t==="done"||t==="success"||t==="succeeded"||t==="complete"?"completed":t==="error"||t==="blocked"||t==="cancelled"||t==="canceled"?"failed":t==="timeout"||t==="timed_out"||t==="freeze"?"stalled":t==="warn"||t==="warning"||t==="slow"?"slow_warn":t==="verify"||t==="checking"?"verifying":t==="think"||t==="reasoning"?"thinking":null}function pt(n){let t=n.trim().toLowerCase();return t==="agy"||t==="google"||t==="gemini"||t==="antigravity"||t==="orchestrator"?"agy":t==="claude"||t==="anthropic"?"claude":"codex"}function fe(n){let t=n.trim().toLowerCase();return t?/deepseek/.test(t)?"deepseek":/google|gemini|gemma/.test(t)?"google":/openai|gpt|^o\d/.test(t)?"openai":/anthropic|claude/.test(t)?"anthropic":"":""}function bi(n){return n.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;")}function me(n){let t=n.size??38,e=n.provider?fe(n.provider):"",i=n.key?` data-orb-key="${bi(n.key)}"`:"",r=e?` data-orb-provider="${e}"`:"";return`<span class="orb" style="--orb-size:${t}px" aria-hidden="true"><canvas class="orb-canvas" data-orb data-orb-state="${n.state}" data-orb-vendor="${n.vendor}"${r}${i} data-orb-size="${t}"></canvas></span>`}function K(n,t){let e=!1;if(t.orbState&&n.dataset.orbState!==t.orbState&&(n.dataset.orbState=t.orbState,e=!0),t.vendor&&n.dataset.orbVendor!==t.vendor&&(n.dataset.orbVendor=t.vendor,e=!0),t.modelProvider!==void 0){let i=fe(t.modelProvider);i&&n.dataset.orbProvider!==i?(n.dataset.orbProvider=i,e=!0):!i&&n.dataset.orbProvider&&(delete n.dataset.orbProvider,e=!0)}if(e){for(let i of rt)if(i.canvas===n){i.redraw();break}gt()}}var ct=new Map;function vi(n){return n?ct.get(n)??null:null}function pe(n,t){if(n&&(ct.set(n,t),ct.size>240)){let e=ct.keys().next().value;typeof e=="string"&&e!==n&&ct.delete(e)}}var Dt=class{canvas;ctx;key;state;vendor;provider="";mode=lt.orbits;opts={};speed=1;tint=qt(he.codex);size=38;dpr=0;time=0;constructor(t,e,i){this.canvas=t,this.ctx=e,this.key=t.dataset.orbKey??"",this.state=dt(t.dataset.orbState??"")??"queued",this.vendor=pt(t.dataset.orbVendor??"codex"),this.provider=t.dataset.orbProvider??"",this.time=vi(this.key)??(i?.6:0),this.resolve()}resolve(){let t=ui[this.state],e=It(t.library,mi(Number(this.canvas.dataset.orbSize??38)));this.mode=lt[e.mode],this.opts=e.opts,this.speed=e.speed*t.speed,this.tint=fi(this.state,this.vendor,this.provider)}readState(){let t=dt(this.canvas.dataset.orbState??""),e=pt(this.canvas.dataset.orbVendor??this.vendor),i=this.canvas.dataset.orbProvider??"";t===this.state&&e===this.vendor&&i===this.provider||(this.state=t??this.state,this.vendor=e,this.provider=i,this.resolve())}measure(){let t=this.canvas.getBoundingClientRect(),e=Number(this.canvas.dataset.orbSize??38),i=Math.max(16,Math.min(120,Math.round(t.width||e))),r=Math.min(3,Math.max(1,window.devicePixelRatio||1));i===this.size&&r===this.dpr||(this.size=i,this.dpr=r,this.canvas.width=Math.round(i*r),this.canvas.height=Math.round(i*r))}draw(){let t=this.ctx;t.setTransform(this.dpr,0,0,this.dpr,0,0),t.clearRect(0,0,this.size,this.size);let e=this.mode(this.size,this.time,this.opts);vt(t,e,!0,this.tint)}prime(){this.measure(),this.draw(),pe(this.key,this.time)}step(t){this.readState(),this.measure(),this.time+=t*this.speed,this.draw(),pe(this.key,this.time)}redraw(){this.readState(),this.measure(),this.draw()}},rt=new Set,ge=new WeakSet,j=0,nt=0,ue=!1,yt=typeof window<"u"&&typeof window.matchMedia=="function"?window.matchMedia("(prefers-reduced-motion: reduce)"):null;function gt(){j!==0||document.hidden||yt?.matches||(j=window.requestAnimationFrame(yi))}function yi(n){j=0;let t=nt===0?1/60:Math.min(.05,(n-nt)/1e3);nt=n;let e=!1;for(let i of rt){if(!i.canvas.isConnected){rt.delete(i);continue}e=!0,i.step(t)}e&&gt()}function xi(){ue||typeof window>"u"||(ue=!0,window.addEventListener("resize",()=>{for(let n of rt)n.redraw()}),document.addEventListener("visibilitychange",()=>{document.hidden?(j!==0&&window.cancelAnimationFrame(j),j=0,nt=0):(nt=0,gt())}),yt?.addEventListener("change",()=>{if(yt.matches){j!==0&&window.cancelAnimationFrame(j),j=0;for(let n of rt)n.redraw()}else nt=0,gt()}))}function ot(n){xi();let t=n.querySelectorAll("canvas[data-orb]");for(let e of t){if(ge.has(e))continue;let i=e.getContext("2d");if(!i)continue;ge.add(e);let r=new Dt(e,i,yt?.matches??!1);rt.add(r),r.prime()}gt()}function wt(n){return n.lifecycle!=="idle"?null:n.capabilities.claude===!1&&n.capabilities.codex===!1?"\u4EC5\u4E0A\u4E0B\u6587\u76D1\u63A7 \xB7 \u672A\u68C0\u6D4B\u5230 claude / codex CLI":null}function E(n){return n!==null&&typeof n=="object"&&!Array.isArray(n)?n:{}}function B(n){return Array.isArray(n)?n:[]}function l(n,...t){for(let e of t)if(n[e]!==void 0&&n[e]!==null)return n[e]}function P(n,t=""){return typeof n=="string"?n.trim():typeof n=="number"&&Number.isFinite(n)?String(n):t}function v(n){if(typeof n=="number"&&Number.isFinite(n))return n;if(typeof n=="string"&&n.trim()){let t=Number(n);return Number.isFinite(t)?t:null}return null}function N(n){return typeof n=="boolean"?n:typeof n=="string"?/^(1|true|yes|on)$/i.test(n.trim()):!1}function Q(n){let t=v(n);return t===null?null:t>0&&t<=1?t*100:t}function ht(n,t,e){return Math.min(e,Math.max(t,n))}function Vt(n){let t=v(n);return t===null?null:ht(t,0,100)}function C(...n){for(let t of n){let e=P(t);if(e)return e}return""}function ki(n){let t=P(n).toLowerCase();return t==="coarse"||t==="\u7EC6"||t==="\u7C97"?t==="\u7EC6"?"fine":"coarse":t==="fine"?"fine":"balanced"}function Bt(n){let t=P(n).toLowerCase();return t==="tripped"||t==="trip"||t==="fault"||t==="p0"?"tripped":t==="warn"||t==="warning"||t==="stalled"||t==="p1"?"warn":t==="running"||t==="busy"||t==="p2"?"running":t==="done"||t==="ready"||t==="complete"||t==="p3"?"done":t==="idle"||t==="quiet"||t==="p4"?"idle":null}function jt(n){let t=Math.max(0,Math.floor(n));return t>=3600?`${Math.floor(t/3600)}h${Math.floor(t%3600/60)}m`:t>=60?`${Math.floor(t/60)}m${String(t%60).padStart(2,"0")}s`:`${t}s`}var wi=/running|active|executing|working|in_progress|in-progress|started|queued|pending|dispatching/;function Mi(n){return B(n).map(t=>{let e=E(t),i=C(l(e,"label","title","name","key","id"));return i?{name:C(l(e,"name","key","id"),i),label:i,status:P(l(e,"status","state"),"unknown").toLowerCase()}:null}).filter(t=>t!==null)}var Ti=/^[\sMADRCU?!]{1,3}\s+/;function Si(n){if(typeof n=="string"){let i=n.trim();return i?(i=i.replace(Ti,"").trim(),i=(i.includes(" -> ")?i.split(" -> ").pop()??i:i).replace(/^"|"$/g,"").trim(),i?{path:i,additions:0,deletions:0,outside:!1}:null):null}let t=E(n),e=C(l(t,"path","file","name"));return e?{path:e,additions:Math.max(0,v(l(t,"additions","added","add","insertions"))??0),deletions:Math.max(0,v(l(t,"deletions","deleted","del","removed"))??0),outside:N(l(t,"outside","outside_allowed_paths"))}:null}function be(n,t){return B(n).map(e=>{let i=Si(e);return i?(i.outside=i.outside||t.includes(i.path),i):null}).filter(e=>e!==null)}function ut(n){if(Array.isArray(n))return n.map(e=>P(e)).filter(Boolean).slice(-40);let t=P(n);return t?t.split(/\r?\n/).filter(Boolean).slice(-40):[]}function Ci(n){let t=E(n),e=C(l(t,"id","job_id","task_id","subtask_id"));if(!e)return null;let i=P(l(t,"status","state"),"unknown").toLowerCase(),r=E(l(t,"verification","verification_gate")),o=E(l(t,"telemetry","usage")),s=E(t.logs),a=E(l(r,"diff_scope","diffScope")),c=B(l(a,"outside_allowed_paths","outsideAllowedPaths")).map(y=>P(y)).filter(Boolean),d=v(l(a,"files_changed","filesChanged")),f=d!==null?{filesChanged:d,insertions:v(l(a,"insertions","added"))??0,deletions:v(l(a,"deletions","deleted"))??0,outside:c}:null,m=E(l(r,"review")),p=P(l(m,"status"),"not_required").toLowerCase(),g=Object.keys(m).length>0?{status:p,crossReviewed:N(l(m,"cross_reviewed","crossReviewed")),reviewer:C(l(m,"reviewer_executor","reviewerExecutor")),summary:C(l(m,"summary"))}:null,b=be(l(t,"changed_files","changedFiles","files"),c),h=v(l(t,"idle_sec","idleSec"))??0,u=C(l(t,"activity_label","activityLabel","activity"),l(t,"status_text","statusText"));return{id:e,title:C(l(t,"task_title","taskTitle","title"),"\u6267\u884C\u4EFB\u52A1"),batchId:C(l(t,"batch_id","batchId")),executor:P(l(t,"executor","agent"),"codex").toLowerCase(),vendor:pt(P(l(t,"vendor","executor","agent"))),status:i,stage:P(l(t,"stage"),""),orbState:dt(P(l(t,"orb_state","orbState"))),loopHealth:P(l(t,"loop_health","loopHealth"),"ok").toLowerCase(),idleSec:h,summary:C(l(t,"summary","summary_preview","summaryPreview","last_message","lastMessage","message")),activity:u||(i==="unknown"?"\u7B49\u5F85\u8C03\u5EA6":""),startedAt:v(l(t,"started_at","startedAt")),finishedAt:v(l(t,"finished_at","finishedAt")),checks:Mi(r.checks),gateStatus:P(l(r,"gate_status","gateStatus")).toLowerCase(),diffStat:C(l(t,"diff_stat","diffStat")),elapsedSec:Math.max(0,v(l(t,"elapsed_sec","elapsedSec"))??0),diffScope:f,review:g,files:b,logTail:[...ut(l(t,"stdout_tail","stdoutTail")),...ut(s.stdout),...ut(l(t,"stderr_tail","stderrTail")),...ut(s.stderr)].slice(-40),tokens:v(l(o,"total_tokens","totalTokens"))??(v(l(o,"input_tokens","inputTokens"))??0)+(v(l(o,"output_tokens","outputTokens"))??0),turns:v(l(o,"turns"))??0,cost:v(l(o,"cost_usd","costUsd")),cacheHit:Q(l(o,"cache_hit_rate","cacheHitRate"))}}var ve=[{key:"unit",label:"\u5355\u6D4B",re:/unit|test|spec|vitest|jest|pytest|单测|测试/i},{key:"type",label:"\u7C7B\u578B\u68C0\u67E5",re:/type|tsc|类型/i},{key:"build",label:"\u6784\u5EFA",re:/build|bundle|compile|构建/i},{key:"scope",label:"\u8303\u56F4",re:/scope|path|diff|range|范围/i}];function Kt(n){let t=n.toLowerCase();return t==="passed"||t==="pass"||t==="ok"||t==="success"?"pass":t==="failed"||t==="fail"||t==="error"?"fail":t==="warning"||t==="warn"?"warn":t==="pending"||t==="unknown"?"pending":"missing"}function Mt(n){let t=ve.map(i=>{let r=n.checks.find(o=>i.re.test(o.name)||i.re.test(o.label));return{key:i.key,label:i.label,status:r?Kt(r.status):"missing"}}),e=t.find(i=>i.key==="scope");return e&&e.status==="missing"&&n.diffScope&&(e.status=n.diffScope.outside.length?"warn":"pass"),t}function Jt(n){if(!n.review)return null;let t=n.review.status,e=t==="approved"?"approved":t==="changes_requested"||t==="rejected"?"rejected":t==="pending"?"pending":"none";return e==="none"&&!n.review.crossReviewed?null:{status:e,summary:n.review.summary,implementer:st(n.vendor),reviewer:n.review.reviewer?Ei(n.review.reviewer):"\u8DE8\u5F15\u64CE\u5BA1\u67E5"}}function Ei(n){let t=n.toLowerCase();return t.includes("claude")||t.includes("anthropic")?"Claude":t.includes("codex")||t.includes("openai")||t.includes("gpt")?"Codex":t.includes("agy")||t.includes("gemini")||t.includes("google")?"AGY":n}function st(n){return n==="claude"?"Claude":n==="agy"?"AGY":"Codex"}function et(n){return wi.test(n.status)||n.orbState==="executing"||n.orbState==="thinking"||n.orbState==="verifying"}function at(n){return/(^|_)(done|completed|complete|success|succeeded|passed|finished)($|_)/.test(n.status)||n.orbState==="completed"}function Z(n){return n.loopHealth==="tripped"||/fail|error|cancel|timeout|blocked|tripped/.test(n.status)||n.orbState==="failed"}function U(n){return n.loopHealth==="warning"||n.orbState==="stalled"||n.orbState==="slow_warn"||n.idleSec>=180}function kt(n){return n.gateStatus==="failed"||n.review?.status==="changes_requested"||n.review?.status==="rejected"?!0:Mt(n).some(t=>t.status==="fail")}function ye(n){return n.gateStatus==="warning"?!0:Mt(n).some(t=>t.status==="warn")}function Li(n){return n.some(t=>t.loopHealth==="tripped"||Z(t)||kt(t))?"tripped":n.some(t=>U(t)||ye(t))?"warn":n.some(et)?"running":n.length>0&&n.every(at)?"done":"idle"}var _i=new Set(["run","verify"]);function xe(n){return n.loopHealth==="tripped"||Z(n)?"fail":U(n)?"warn":at(n)?"pass":n.orbState==="verifying"||n.stage==="verify"?"verify":et(n)?"run":"queued"}function ke(n){return n.orbState?n.orbState:n.loopHealth==="tripped"||Z(n)?"failed":U(n)?"stalled":at(n)?"completed":n.stage==="verify"||n.status.includes("verif")?"verifying":et(n)?"executing":"queued"}function we(n){return n.loopHealth==="tripped"?"\u5DF2\u7194\u65AD":Z(n)?"\u5931\u8D25":U(n)?"\u5361\u987F":at(n)?"\u2713 \u5DF2\u901A\u8FC7":n.orbState==="verifying"||n.stage==="verify"?"\u9A8C\u8BC1\u4E2D":et(n)?"\u6267\u884C\u4E2D":"\u6392\u961F\u4E2D"}function Hi(n){return n.activity?n.activity:n.loopHealth==="tripped"?"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u5E76\u7B49\u5F85\u5904\u7406\u3002":U(n)&&n.idleSec>0?`\u5DF2 ${jt(n.idleSec)} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u6B63\u5728\u7B49\u5F85\u4E0B\u4E00\u6B65\u3002`:at(n)?"\u5168\u90E8\u9A8C\u6536\u9879\u901A\u8FC7\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002":et(n)?"\u6B63\u5728\u6267\u884C\uFF0C\u8FDB\u5EA6\u4F1A\u81EA\u52A8\u5237\u65B0\u3002":"\u7B49\u5F85\u4E0A\u6E38\u4EFB\u52A1\u5B8C\u6210\u540E\u5F00\u59CB\u3002"}function $i(n,t){if(n.length===0)return{nodes:[],edges:[]};let e=n.slice().sort((g,b)=>{let h=u=>Z(u)||U(u)?0:et(u)?1:2;return h(g)-h(b)}).slice(0,4),s=[{id:"brain",title:"AGY \u5927\u8111",subtitle:"\u89C4\u5212\u4E0E\u6C47\u603B",vendor:"agy",orbState:t==="tripped"?"failed":t==="warn"?"stalled":t==="running"?"thinking":t==="done"?"completed":"queued",tone:t==="tripped"?"fail":t==="warn"?"warn":t==="running"?"run":t==="done"?"pass":"queued",pill:t==="tripped"?"\u7194\u65AD\u6B62\u635F":t==="warn"?"\u7B49\u5F85\u51B3\u7B56":t==="running"?"\u8C03\u5EA6\u4E2D":t==="done"?"\u672C\u8F6E\u5DF2\u6C47\u603B":"\u5F85\u547D",col:0,row:0,jobId:"",status:t,gateStatus:"missing",diffStat:"",elapsedSec:0,activity:"",note:t==="running"?"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u96F6 Token \u540E\u53F0\u7B49\u5F85\u6279\u6B21\u7ED3\u679C\u3002":t==="tripped"?"\u5DF2\u505C\u6B62\u6D3E\u53D1\u65B0\u4EFB\u52A1 \xB7 \u7B49\u5F85\u4F60\u51B3\u5B9A\u662F\u5426\u63A5\u7BA1\u4FEE\u590D\u3002":t==="done"?"\u672C\u8F6E\u7ED3\u679C\u5DF2\u6C47\u603B \xB7 \u968F\u65F6\u53EF\u4EE5\u5F00\u59CB\u4E0B\u4E00\u6279\u9700\u6C42\u3002":"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u968F\u65F6\u5F85\u547D\u3002",gates:[],review:null,files:[],logTail:[],summary:""}];e.forEach((g,b)=>{s.push({id:`job:${g.id}`,title:`${st(g.vendor)} \xB7 ${g.title}`,subtitle:g.executor,vendor:g.vendor,orbState:ke(g),tone:xe(g),pill:we(g),col:1,row:b,jobId:g.id,status:g.status,gateStatus:Kt(g.gateStatus),diffStat:g.diffStat,elapsedSec:g.elapsedSec,activity:Hi(g),note:"",gates:Mt(g),review:Jt(g),files:g.files,logTail:g.logTail.length?g.logTail.slice(-8):[],summary:g.summary})});let a=e.map(Jt),c=a.some(g=>g!==null),d="queued",f="\u5F85\u5BA1\u67E5",m="queued";if(c){let g=a.some(u=>u?.status==="rejected"),b=a.some(u=>u?.status==="pending"),h=a.every(u=>u===null||u.status==="approved");g?(d="fail",f="\u6253\u56DE",m="failed"):b?(d="verify",f="\u5BA1\u67E5\u4E2D",m="verifying"):h&&(d="pass",f="\u2713 \u5DF2\u901A\u8FC7",m="completed"),s.push({id:"review",title:"\u8DE8\u5F15\u64CE\u5BA1\u67E5",subtitle:"\u72EC\u7ACB\u590D\u6838",vendor:"claude",orbState:m,tone:d,pill:f,col:2,row:0,jobId:"",status:"review",gateStatus:"missing",diffStat:"",elapsedSec:0,activity:"",note:a.find(u=>u?.summary)?.summary||"\u7531\u53E6\u4E00\u6267\u884C\u5668\u72EC\u7ACB\u590D\u6838\u5B9E\u73B0\u6B63\u786E\u6027\u4E0E\u56DE\u5F52\u98CE\u9669\u3002",gates:[],review:null,files:[],logTail:[],summary:""})}let p=[];for(let g of s.filter(b=>b.col===1))p.push({from:"brain",to:g.id,tone:g.tone}),c&&p.push({from:g.id,to:"review",tone:d});return{nodes:s,edges:p}}function Oi(n){let t=new Map;for(let s of n){let a=t.get(s.col)??[];a.push(s),t.set(s.col,a)}let e=[],i=t.get(0)??[],r=t.get(1)??[],o=t.get(2)??[];for(let s of r){for(let a of i)e.push({from:a.id,to:s.id,tone:s.tone});for(let a of o)e.push({from:s.id,to:a.id,tone:a.tone})}return e}function Ri(n,t){return B(n).map(e=>{let i=E(e),r=C(l(i,"id","node_id","key"));if(!r)return null;let s=C(l(i,"job_id","jobId"))||(r!=="brain"&&r!=="review"&&t.some(y=>y.id===r)?r:""),a=t.find(y=>y.id===s),c=P(l(i,"state","orb_state","orbState")),d=v(l(i,"col","column")),f=P(l(i,"kind")).toLowerCase(),m=d===0?0:d===1?1:d===2?2:f==="brain"||r==="brain"?0:f==="reviewer"?2:1,p=P(l(i,"tone")).toLowerCase(),g=dt(c),h=p==="pass"||p==="run"||p==="warn"||p==="fail"||p==="queued"||p==="verify"?p:a?xe(a):g==="failed"?"fail":g==="completed"?"pass":g==="stalled"||g==="slow_warn"?"warn":g==="verifying"?"verify":g==="executing"||g==="thinking"?"run":"queued",u=a?.files.length?a.files:be(l(i,"changed_files","changedFiles","files"),a?.diffScope?.outside??[]);return{id:r,title:C(l(i,"title","name"),a?.title,"\u6267\u884C\u8282\u70B9"),subtitle:C(l(i,"subtitle","cap"),a?st(a.vendor):C(l(i,"executor"),"")),vendor:pt(C(l(i,"vendor"),l(i,"executor"),a?.executor)),orbState:g??(a?ke(a):"queued"),tone:h,pill:C(l(i,"pill","status_label","statusLabel"),a?we(a):""),col:m,row:v(l(i,"row"))??0,jobId:s,status:C(l(i,"status"),a?.status),gateStatus:Kt(C(l(i,"gate_status","gateStatus"),a?.gateStatus)),diffStat:C(l(i,"diff_stat","diffStat"),a?.diffStat),elapsedSec:Math.max(0,v(l(i,"elapsed_sec","elapsedSec"))??a?.elapsedSec??0),activity:C(l(i,"activity"),a?.activity),note:C(l(i,"note","detail"),""),gates:a?Mt(a):[],review:a?Jt(a):null,files:u,summary:C(l(i,"summary"),a?.summary,l(i,"summary_excerpt","summaryExcerpt")),logTail:(()=>{let y=ut(l(i,"log_tail","logTail")).slice(-8);return y.length?y:a?.logTail.slice(-8)??[]})()}}).filter(e=>e!==null)}var Gt={system:"\u7CFB\u7EDF\u63D0\u793A",tools:"\u5185\u7F6E\u5DE5\u5177",mcp:"MCP & Skills",rules:"\u89C4\u5219\u4E0E\u8BB0\u5FC6",history:"\u5BF9\u8BDD\u5386\u53F2"},Pi=["system","tools","mcp","rules","history"];function zi(n,t){let e=`${n} ${t}`.toLowerCase();return/system[_\s-]*prompt|系统提示|系统指令/.test(e)?"system":/system[_\s-]*tool|内置工具|工具定义/.test(e)?"tools":/mcp|skill|工具服务|技能/.test(e)?"mcp":/memor|rule|规则|记忆|memory[_\s-]*file/.test(e)?"rules":/message|history|conversation|对话|历史/.test(e)?"history":null}function Ai(n){let t=new Map;for(let e of n){let i=t.get(e.key);i?(i.pct+=e.pct,i.tokens+=e.tokens):t.set(e.key,{...e})}return Pi.map(e=>t.get(e)).filter(e=>e!==void 0)}function Fi(n,t,e){let i=[];for(let o of B(n.buckets)){let s=E(o),a=zi(P(l(s,"key")),P(l(s,"label")));if(!a)continue;let c=v(l(s,"tokens"))??0,d=Vt(l(s,"pct"))??(e>0?c/e*100:0);i.push({key:a,label:Gt[a],pct:d,tokens:c})}let r=E(l(n,"segments","segs"));if(i.length===0&&Object.keys(r).length>0){let o={sys:"system",system:"system",tools:"tools",mcp:"mcp",rules:"rules",history:"history"};for(let[s,a]of Object.entries(r)){let c=o[s.toLowerCase()];if(!c)continue;let d=Q(a)??0;i.push({key:c,label:Gt[c],pct:d,tokens:Math.round(t*d/100)})}}return i.length===0&&t>0&&i.push({key:"history",label:Gt.history,pct:e>0?t/e*100:0,tokens:t}),Ai(i)}function Ni(n){return B(n.turns).map(t=>{let e=E(t);if(P(e.kind).toLowerCase()==="checkpoint")return{hit:0,gapSec:v(l(e,"gap_sec","gapSec")),newTokens:0,cold:!1,expected:!0,label:C(l(e,"label"),"\u538B\u7F29\u68C0\u67E5\u70B9")};let i=Q(l(e,"cache_hit_rate","cacheHitRate","hit"));if(i===null)return null;let r=P(e.kind).toLowerCase();return{hit:ht(i,0,100),gapSec:v(l(e,"gap_sec","gapSec")),newTokens:Math.max(0,(v(l(e,"input_tokens","inputTokens","total_prompt_tokens","totalPromptTokens"))??0)-(v(l(e,"cache_read_tokens","cacheReadTokens"))??0)),cold:N(l(e,"is_cold_start","isColdStart")),expected:r==="checkpoint"||N(l(e,"expected")),label:C(l(e,"label"),`\u7B2C ${v(l(e,"turn_number","turnNumber"))??0} \u8F6E`)}}).filter(t=>t!==null).slice(-12)}function Ii(n){return n.filter(t=>t.cacheHit!==null&&t.turns>0).slice(0,12).reverse().map(t=>({hit:ht(t.cacheHit??0,0,100),gapSec:null,newTokens:t.tokens,cold:!1,expected:!1,label:t.title}))}function qi(n){let t=0,e=0;for(let i of n)i.cacheHit===null||i.tokens<=0||(t+=i.cacheHit*i.tokens,e+=i.tokens);return e>0?t/e:null}function Di(n){let t=v(l(n,"compact_at","compactAt","checkpoint_index"));if(t!==null)return t;let e=B(n.turns).findIndex(i=>P(E(i).kind).toLowerCase()==="checkpoint");return e>=0&&B(n.turns).length<=12?e:null}function Bi(n,t,e){let i=E(n),r=E(l(i,"settings")),o=Math.max(1,v(l(i,"window_limit","windowLimit","context_window","contextWindow"))??1e6),s=Math.max(0,v(l(i,"total_tokens","totalTokens","total_used_tokens","totalUsedTokens","used_tokens","usedTokens","tokens"))??0),a=Vt(l(i,"used_pct","usedPct"))??ht(s/o*100,0,100),c=Math.max(1,v(l(i,"warn_tokens","warnTokens","warn_line","warnLine","compact_warn_tokens","compactWarnTokens"))??v(l(r,"compact_warn_tokens","compactWarnTokens"))??15e4),d=ht(Vt(l(i,"autocompact_buffer_pct","autocompactBufferPct","reserve_pct","reservePct"))??5,0,40),f=E(l(i,"turn_summary","turnSummary")),m=Q(l(i,"cache_hit_rate","cacheHitRate"))??Q(l(f,"latest_cache_hit_rate","latestCacheHitRate"))??qi(e),p=Ni({...i,turns:l(i,"turns","recent_turns","recentTurns")}),g=p.length===0?Ii(e):[],b=p.length>0?p:g,h=v(l(i,"idle_sec","idleSec")),u=N(l(i,"is_latest_cold_start","isLatestColdStart")),y=N(l(i,"ttl_risk","ttlRisk","cache_ttl_risk","cacheTtlRisk"))||N(l(t,"ttl_risk","ttlRisk")),k=v(l(i,"ttl_remaining_sec","ttlRemainingSec","ttl_left_sec","ttlLeftSec","ttl_left","ttlLeft")),x=y&&h!==null?Math.max(0,300-h):0,S=k??x,w=N(l(i,"cache_drop","cacheDrop"))||N(l(f,"latest_is_cold_start","latestIsColdStart"))&&N(l(i,"unexpected_drop","unexpectedDrop")),L=B(i.buckets).length>0||Object.keys(E(l(i,"segments","segs"))).length>0;return{conversationId:C(l(i,"conversation_id","conversationId")),hasData:s>0||L||p.length>0||e.length>0,tokens:s,windowLimit:o,usedPct:a,warnLine:c,reservePct:d,cacheHit:m,cacheDrop:w,latestColdStart:u,ttlRisk:y,ttlLeftSec:S,idleSec:h,segments:Fi(i,s,o),turns:b,turnSource:p.length>0?"session":g.length>0?"executors":"none",compactAt:b===p?Di(i):null,compactionCount:Math.max(0,v(l(i,"compaction_count","compactionCount"))??0),settings:r}}function Gi(n,t,e){let i=E(l(n,"ledger","savings_ledger","savingsLedger")),r=E(l(n,"context")),o=v(l(i,"local_tokens","localTokens","executor_tokens","executorTokens"))??v(l(r,"local_tokens","localTokens"))??t.reduce((h,u)=>h+u.tokens,0),s=v(l(i,"local_turns","localTurns","executor_turns","executorTurns"))??v(l(r,"local_turns","localTurns"))??t.reduce((h,u)=>h+u.turns,0),a=t.map(h=>h.cost).filter(h=>h!==null),c=v(l(i,"local_cost_usd","localCostUsd","executor_cost_usd","executorCostUsd"))??v(l(r,"local_cost_usd","localCostUsd"))??(a.length?a.reduce((h,u)=>h+u,0):null),d=v(l(i,"brain_tokens","brainTokens","antigravity_tokens","antigravityTokens"))??v(l(r,"brain_tokens","brainTokens"))??v(l(n,"brain_tokens","brainTokens"))??(e.hasData?e.tokens:null),f=v(l(i,"brain_turns","brainTurns","antigravity_turns","antigravityTurns"))??v(l(r,"brain_turns","brainTurns"))??v(l(E(r.turn_summary),"all_turns","allTurns"))??null,m=Q(l(i,"offload_pct","offloadPct"))??Q(l(r,"offload_pct","offloadPct"))??null,p=v(l(i,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??v(l(r,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??null,b=C(l(i,"saved_note","savedNote","callout"));return b||(d!==null&&o>0&&d+o>0?b=`\u672C\u5730\u6267\u884C\u5668\u5DF2\u627F\u63A5 ${Math.round(o/(d+o)*100)}% \u6267\u884C\u671F\u8BFB\u5199\u4E0A\u4E0B\u6587\uFF0C\u4E3B\u4F1A\u8BDD\u4EC5\u4FDD\u7559\u51B3\u7B56\u4E0E\u9A8C\u6536\u3002`:b="\u672C\u5730\u6267\u884C\u5668\u5728\u9694\u79BB\u73AF\u5883\u4E2D\u5B8C\u6210\u8BFB\u5199\u4E0E\u6D4B\u8BD5\uFF0C\u4E3B\u4F1A\u8BDD\u53EA\u63A5\u6536\u9A8C\u6536\u7ED3\u8BBA\u3002"),{brainTokens:d,brainTurns:f,localTokens:o,localTurns:s,localCost:c,offloadPct:m,savedTokens:p,savedNote:b}}function xt(n){let t=E(n);return{tokens:Math.max(0,v(l(t,"tok","tokens","total_tokens","totalTokens"))??0),cost:v(l(t,"cost","cost_usd","costUsd","local_cost_usd","localCostUsd")),inputTokens:v(l(t,"input_tokens","inputTokens"))??void 0,outputTokens:v(l(t,"output_tokens","outputTokens"))??void 0,cacheHitRate:Q(l(t,"cache_hit_rate","cacheHitRate")),coldStartCount:v(l(t,"cold_start_count","coldStartCount"))??void 0,localTokens:v(l(t,"local_tokens","localTokens"))??void 0,localCost:v(l(t,"local_cost_usd","localCostUsd"))??void 0,totalJobs:v(l(t,"total_jobs","totalJobs"))??void 0}}function Vi(n,t,e){let i=E(l(n,"usage","usage_windows","usageWindows"))||E(l(t,"usage")),r=xt(l(i,"5h","five_hour","fiveHour")),o=xt(l(i,"reset","since_reset","sinceReset")),s=xt(l(t,"usage_5h","usage5h")),a=xt(l(t,"usage_since_reset","usageSinceReset")),c=e.reduce((g,b)=>g+b.tokens,0),d=e.map(g=>g.cost).filter(g=>g!==null),f=d.length?d.reduce((g,b)=>g+b,0):null,m=l(t,"usage_5h","usage5h")!==void 0,p=l(t,"usage_since_reset","usageSinceReset")!==void 0;return{fiveHour:m?s:r.tokens||r.cost!==null?r:{tokens:c,cost:f},sinceReset:p?a:o.tokens||o.cost!==null?o:{tokens:c,cost:f}}}function Ji(n,t,e){let i=e.filter(s=>s.col===1),r=t.find(s=>s.loopHealth==="tripped")??t.find(Z)??t.find(U)??t[0],o=r?`${st(r.vendor)} \xB7 ${r.title}`:"";if(n==="tripped")return{text:`\u25B2 ${Math.max(1,t.filter(a=>a.loopHealth==="tripped"||Z(a)||kt(a)).length)} \u5F02\u5E38\u7194\u65AD${o?` \xB7 ${r?.title??""}`:""}`,tip:`${o} \u5DF2\u505C\u6B62\uFF0C\u9A8C\u6536\u9879\u672A\u901A\u8FC7\u3002\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002`};if(n==="warn"){let s=Math.max(1,t.filter(c=>U(c)||ye(c)).length),a=r?.idleSec?jt(r.idleSec):"";return{text:`\u25B2 ${s} \u5361\u987F${a?` ${a}`:""}${r?` \xB7 ${r.title}`:""}`,tip:r?`${o} \u5DF2 ${a||"\u4E00\u6BB5\u65F6\u95F4"} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u3002`:"\u6709\u4EFB\u52A1\u9700\u8981\u5173\u6CE8\u3002"}}if(n==="running"){let s=t.filter(et).length||i.length,a=i.filter(c=>c.tone==="run"||c.tone==="verify").slice(0,2).map(c=>c.title.split(" \xB7 ").slice(1).join(" \xB7 ")||c.title);return{text:`${s} \u5E76\u884C\u4E2D${a.length?` \xB7 ${a.join("\u3001")}`:""}`,tip:`\u6B63\u5728\u6267\u884C ${s} \u4E2A\u8282\u70B9\uFF1B\u5B8C\u6210\u540E\u4F1A\u81EA\u52A8\u6C47\u603B\u95E8\u7981\u4E0E\u5BA1\u67E5\u7ED3\u679C\u3002`}}return n==="done"?{text:`\u2713 \u672C\u8F6E ${t.filter(at).length||i.length} \u9879\u5DF2\u9A8C\u6536\u901A\u8FC7`,tip:"\u5168\u90E8\u8282\u70B9\u5B8C\u6210\u5E76\u901A\u8FC7\u9A8C\u6536\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002"}:{text:"\u25C7 GeminIron \u5C31\u7EEA",tip:"\u63D0\u51FA\u9700\u6C42\u540E\u4F1A\u6309\u5F53\u524D\u7C92\u5EA6\u81EA\u52A8\u62C6\u89E3\u5E76\u6D3E\u53D1\u6267\u884C\u5668\u3002"}}function ji(n){let t=n.find(i=>i.loopHealth==="tripped")??n.find(Z)??n.find(kt);if(t){let i=t.loopHealth==="tripped"?"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u6267\u884C":kt(t)?"\u9A8C\u6536\u672A\u901A\u8FC7\uFF0C\u9700\u8981\u4F60\u786E\u8BA4\u4E0B\u4E00\u6B65":"\u6267\u884C\u5931\u8D25\u6216\u9A8C\u6536\u672A\u901A\u8FC7";return{jobId:t.id,danger:!0,title:t.title,text:`${st(t.vendor)}\uFF08${t.title}\uFF09${i}\uFF1B\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002`}}let e=n.find(U);if(e){let i=e.idleSec>0?`${jt(e.idleSec)} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA`:"\u54CD\u5E94\u660E\u663E\u53D8\u6162";return{jobId:e.id,danger:!1,title:e.title,text:`${st(e.vendor)}\uFF08${e.title}\uFF09\u5DF2 ${i}\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u786E\u8BA4\u662F\u5426\u5361\u4F4F\u3002`}}return null}function Ki(n,t){let e=E(l(n,"hotspot")),i=C(l(e,"job_id","jobId"));if(!i)return ji(t);let r=C(l(e,"title"),t.find(s=>s.id===i)?.title,i),o=P(l(e,"severity")).toLowerCase();return{jobId:i,danger:o==="critical"||o==="danger",title:r,text:C(l(e,"message","text","detail"))}}function Ui(n,t){let e=t.filter(o=>o.col===1);if(e.length===0)return"\u672C\u8F6E\u6682\u65E0\u6D3B\u8DC3\u8282\u70B9 \xB7 \u968F\u65F6\u5F85\u547D";let i=e.filter(o=>o.tone==="pass").length,r=e.filter(o=>_i.has(o.tone)).length;return n==="done"?`\u672C\u8F6E ${e.length} \u4E2A\u8282\u70B9 \xB7 \u5168\u90E8\u9A8C\u6536\u901A\u8FC7`:n==="tripped"?`\u672C\u8F6E ${e.length} \u4E2A\u8282\u70B9 \xB7 ${e.length-i} \u4E2A\u9700\u8981\u5904\u7406`:`\u672C\u8F6E\u8FDB\u5EA6\uFF1A${i}/${e.length} \u5DF2\u901A\u8FC7${r?` \xB7 ${r} \u5E76\u884C\u4E2D`:""}`}function Ut(n){let t=E(n),e=E(l(t,"dashboard_state","dashboardState","dashboard","state","data")),i=Object.keys(e).length?{...e,...t}:t,r=B(l(i,"jobs","tasks","workers")).map(Ci).filter(H=>H!==null),o=C(l(i,"focus_batch_id","focusBatchId"),l(E(l(i,"topology")),"batch_id","batchId"));for(let H of r)H.batchId||(H.batchId=o);let s=E(l(i,"priority_state","priorityState")),c=Bt(l(i,"priority_state","priorityState"))??Bt(l(s,"lifecycle","state","tone","level"))??Bt(l(i,"lifecycle","status"))??Li(r),d=E(l(i,"topology","topology_state","topologyState")),f=Ri(d.nodes,r),m=$i(r,c),p=f.length>0?f:m.nodes,g=B(d.edges).length?B(d.edges).map(H=>{let O=E(H),I=C(l(O,"from","source","source_id","sourceId")),A=C(l(O,"to","target","target_id","targetId"));if(!I||!A)return null;let $=P(l(O,"tone","state")).toLowerCase(),z=$==="pass"||$==="run"||$==="warn"||$==="fail"||$==="queued"||$==="verify"?$:p.find(V=>V.id===A)?.tone??"queued";return{from:I,to:A,tone:z}}).filter(H=>H!==null):f.length>0?Oi(p):m.edges,b=l(i,"pulse","priority_pulse","priorityPulse"),h=E(b),u=Ji(c,r,p),y=C(typeof b=="string"?b:void 0,l(h,"text","label","title"),u.text),k=C(l(h,"tip","detail","hint"),u.tip),x=E(l(i,"context","context_breakdown","contextBreakdown")),S=Bi(x,i,r),w=Gi(i,r,S),L=E(l(i,"active_project","activeProject","project")),M=C(l(L,"project_name","projectName"),l(i,"project_name","projectName"))||"\u5F53\u524D\u9879\u76EE",T=E(l(i,"capabilities")),_=Object.keys(T).length>0,R={claude:_?N(l(T,"claude")):!0,codex:_?N(l(T,"codex")):!0,agentapi:_?N(l(T,"agentapi")):!0};return{lifecycle:c,pulseText:y,pulseTip:k,granularity:ki(l(i,"delegation_granularity","delegationGranularity","granularity")),projectName:M,progress:C(l(i,"progress"),Ui(c,p)),capabilities:R,nodes:p,edges:g,hotspot:Ki(h,r),context:S,ledger:w,usage:Vi(i,x,r),degraded:N(l(i,"degraded","offline"))}}var wn=ve.map(n=>({key:n.key,label:n.label}));var Me={system:"var(--gi-accent)",tools:"var(--gi-sky)",mcp:"var(--gi-emerald)",rules:"var(--gi-terracotta)",history:"#93a4c4"};function q(n){return Number.isFinite(n)?Math.abs(n)>=1e6?`${(n/1e6).toFixed(2).replace(/\.0+$/,"")}M`:Math.abs(n)>=1e3?`${(n/1e3).toFixed(1).replace(/\.0+$/,"")}k`:String(Math.max(0,Math.round(n))):"\u2014"}function Te(n){return n===null||!Number.isFinite(n)?"\u2014":n===0?"$0":n<.01?`$${n.toFixed(4)}`:n<1?`$${n.toFixed(3)}`:`$${n.toFixed(2)}`}function Se(n){let t=Math.max(0,Math.round(n));if(t<=0)return"\u23F1 \u7F13\u5B58\u5DF2\u8FC7\u671F";let e=Math.floor(t/60),i=t%60;return`\u23F1 \u7F13\u5B58\u5269 ${e}m${String(i).padStart(2,"0")}s`}function Wi(n,t){let e=t.gapSec===null?"":` \xB7 \u8DDD\u79BB\u4E0A\u8F6E ${Math.round(t.gapSec)}s`,i=t.cold?" \xB7 \u975E\u9884\u671F\u51B7\u542F\u52A8":t.expected?" \xB7 \u9884\u671F\u51B7\u542F\u52A8":"";return`\u7B2C ${n+1} \u8F6E \xB7 \u547D\u4E2D ${Math.round(t.hit)}%${e}${t.newTokens>0?` \xB7 +${q(t.newTokens)} \u65B0\u8F93\u5165`:""}${i}`}var Tt=class{adapter;notify;onOpenUsage;tooltip;meter;spark;ledger;callout;footer;lastState=null;usageWindow="5h";meterSignature="";sparkSignature="";ledgerSignature="";footerSignature="";calloutSignature="";ttlBase=0;ttlAnchor=0;ttlTimer;disposed=!1;constructor(t,e={}){this.adapter=e.adapter,this.notify=e.notify,this.onOpenUsage=e.onOpenUsage,t.classList.add("gi-ledger"),e.compact&&t.classList.add("is-compact"),t.innerHTML=`
      <div class="gi-ctx-meter" data-ctx-meter></div>
      <div class="gi-spark" data-spark></div>
      <div class="gi-savings" data-ledger></div>
      <div class="gi-callout" data-callout hidden></div>
      <div class="gi-usage-foot" data-usage-foot></div>
      <div class="gi-tip" data-tip hidden></div>`,this.meter=t.querySelector("[data-ctx-meter]"),this.spark=t.querySelector("[data-spark]"),this.ledger=t.querySelector("[data-ledger]"),this.callout=t.querySelector("[data-callout]"),this.footer=t.querySelector("[data-usage-foot]"),this.tooltip=t.querySelector("[data-tip]"),t.addEventListener("click",i=>{this.onClick(i)}),t.addEventListener("mouseover",i=>this.onHover(i)),t.addEventListener("mouseout",i=>this.onLeave(i))}dispose(){this.disposed=!0,this.ttlTimer!==void 0&&window.clearInterval(this.ttlTimer),this.ttlTimer=void 0}update(t){this.disposed||(this.lastState=t,this.renderMeter(t.context),this.renderSpark(t.context),this.renderLedger(t.context,t.ledger),this.renderCallout(t.context,t.ledger),this.renderFooter(t),this.syncTtlTimer(t.context))}syncTtlTimer(t){t.ttlRisk?(this.ttlBase=Math.max(0,t.ttlLeftSec),this.ttlAnchor=Date.now(),this.ttlTimer===void 0&&(this.ttlTimer=window.setInterval(()=>this.tickTtl(),1e3)),this.tickTtl()):(this.ttlTimer!==void 0&&window.clearInterval(this.ttlTimer),this.ttlTimer=void 0)}tickTtl(){if(this.disposed)return;let t=this.meter.querySelector("[data-ttl-live]");if(!t)return;let e=Math.floor((Date.now()-this.ttlAnchor)/1e3),i=Math.max(0,this.ttlBase-e),r=Se(i);t.textContent!==r&&(t.textContent=r),t.classList.toggle("is-dead",i<=0)}renderMeter(t){let e=[t.tokens,t.windowLimit,t.usedPct,t.warnLine,t.reservePct,t.cacheHit,t.segments.map(h=>`${h.key}:${h.pct}`).join(","),t.ttlRisk,t.idleSec].join("|");if(e===this.meterSignature)return;this.meterSignature=e;let i=t.tokens,r=t.windowLimit,o=t.warnLine-i,s=t.segments,a=s.reduce((h,u)=>h+u.pct,0),c=s.find(h=>h.key==="history"),d=Math.max(0,95-a);c&&d>.5&&(c.pct+=d);let f=s.map(h=>`<span class="gi-ctx-seg" style="width:${Math.max(1,h.pct).toFixed(2)}%;background:${Me[h.key]??"var(--gi-ink-faint)"}" data-tip="${G(`${h.label} \xB7 ${q(h.tokens)} tokens \xB7 ${h.pct.toFixed(1)}%`)}"></span>`).join(""),m=s.map(h=>`<span><i style="background:${Me[h.key]??"var(--gi-ink-faint)"}"></i>${G(h.label)} ${Math.round(h.pct)}%</span>`).join(""),p=`<span class="gi-ctx-seg is-reserve" style="width:${t.reservePct}%" data-tip="${G(`\u81EA\u52A8\u538B\u7F29\u4FDD\u7559\u533A \xB7 ${t.reservePct}% \xB7 \u7EA6 ${q(r*t.reservePct/100)} tokens`)}"></span>`,g=t.cacheHit===null?"":t.cacheHit<60?"bad":t.cacheHit<80?"warn":"",b=t.ttlRisk?`<span class="gi-ttl-live${t.ttlLeftSec<=0?" is-dead":""}" data-ttl-live>${Se(t.ttlLeftSec)}</span>`:"";this.meter.innerHTML=`
      <div class="gi-ctx-head">
        <strong>\u4E3B\u4F1A\u8BDD\u4E0A\u4E0B\u6587 ${q(i)} / ${q(r)}</strong>
        <span class="mono">${Math.round(t.usedPct)}%</span>
      </div>
      <div class="gi-ctx-stack">${f}${p}</div>
      <div class="gi-ctx-legend">${m}<span><i class="is-reserve"></i>\u538B\u7F29\u9884\u7559 ${t.reservePct}%</span></div>
      <div class="gi-ctx-sub">
        <span class="${o<=0?"bad":""}">${o>0?`\u8DDD ${q(t.warnLine)} \u9884\u8B66\u7EBF\u5269 ${q(o)}`:`\u5DF2\u8D8A\u8FC7 ${q(t.warnLine)} \u9884\u8B66\u7EBF ${q(-o)}`}</span>
        <span>\u81EA\u52A8\u538B\u7F29\u9884\u7559 ${t.reservePct}%</span>
        <span class="${g}">\u7F13\u5B58 ${t.cacheHit===null?"\u2014":`${Math.round(t.cacheHit)}%`}</span>
        ${b}
      </div>`}renderSpark(t){let e=t.turns.slice(-12),i=[e.map(c=>`${c.hit}:${c.cold?1:0}:${c.expected?1:0}`).join(","),t.compactAt,t.turnSource].join("|");if(i===this.sparkSignature)return;if(this.sparkSignature=i,e.length===0){this.spark.innerHTML=`
        <div class="gi-spark-head"><strong>\u6700\u8FD1 12 \u8F6E\u7F13\u5B58\u5FC3\u8DF3</strong><span>\u6682\u65E0\u9010\u8F6E\u6570\u636E</span></div>
        <div class="gi-spark-empty">\u4EA7\u751F\u4E00\u8F6E\u5BF9\u8BDD\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u6BCF\u6B21\u8BF7\u6C42\u7684\u7F13\u5B58\u547D\u4E2D\u8D8B\u52BF\u3002</div>`;return}let r=e[e.length-1],o=r.hit<60?"var(--gi-crimson)":r.hit<80?"var(--gi-amber)":"var(--gi-emerald)",s=e.map((c,d)=>{let f=c.cold?"bad":c.expected||c.hit<80?"mid":"hi",m=Math.max(5,Math.round(c.hit/100*29));return`<i class="gi-spark-bar is-${f}" style="height:${m}px" data-tip="${G(Wi(d,c))}"></i>`}).join(""),a=t.compactAt!==null&&t.compactAt>=0?`<span class="gi-spark-divider" style="left:${(t.compactAt/e.length*100).toFixed(1)}%" data-tip="\u4E0A\u6B21 /compact \u68C0\u67E5\u70B9"></span>`:"";this.spark.innerHTML=`
      <div class="gi-spark-head">
        <strong>\u6700\u8FD1 12 \u8F6E\u7F13\u5B58\u5FC3\u8DF3</strong>
        <span>\u6700\u65B0\u547D\u4E2D <span class="mono" style="color:${o}">${Math.round(r.hit)}%</span>${r.cold?" \xB7 \u610F\u5916\u6389\u7F13\u5B58":""}${t.turnSource==="executors"?" \xB7 \u6267\u884C\u5668\u805A\u5408":""}</span>
      </div>
      <div class="gi-spark-wrap"><div class="gi-spark-bars">${s}</div>${a}</div>
      <div class="gi-spark-legend">
        <span><i style="background:var(--gi-emerald)"></i>\u226580% \u9AD8\u547D\u4E2D</span>
        <span><i style="background:var(--gi-amber)"></i>\u9884\u671F\u51B7\u542F\u52A8</span>
        <span><i style="background:var(--gi-crimson)"></i>\u610F\u5916\u6389\u7F13\u5B58</span>
        <span><i class="is-divider"></i>\u2506 /compact</span>
      </div>`}renderLedger(t,e){let i=[e.brainTokens,e.brainTurns,e.localTokens,e.localTurns,e.localCost,t.tokens].join("|");if(i===this.ledgerSignature)return;this.ledgerSignature=i;let r=e.brainTokens??(t.hasData?t.tokens:null),o=e.brainTurns??(t.idleSec===null&&t.turns.length?t.turns.length:null);this.ledger.innerHTML=`
      <div class="gi-ledger-card">
        <div class="gi-ledger-label"><span>Antigravity \u5927\u8111</span><span class="mono">${o===null?"\u2014":`${o} \u8F6E`}</span></div>
        <div class="gi-ledger-value">${r===null?"\u2014":q(r)}</div>
        <div class="gi-ledger-sub">\u4EC5\u627F\u62C5\u51B3\u7B56\u3001\u62C6\u5206\u4E0E\u9A8C\u6536</div>
      </div>
      <div class="gi-ledger-card">
        <div class="gi-ledger-label"><span>\u672C\u5730\u6267\u884C\u5668 Codex / Claude</span><span class="mono">${e.localTurns} \u8F6E</span></div>
        <div class="gi-ledger-value">${q(e.localTokens)}</div>
        <div class="gi-ledger-sub">${e.localCost===null?"\u96F6\u4E3B\u4F1A\u8BDD\u81A8\u80C0":`\u4F30\u7B97 ${Te(e.localCost)} \xB7 \u96F6\u4E3B\u4F1A\u8BDD\u81A8\u80C0`}</div>
      </div>`}renderCallout(t,e){let i=t.tokens>=t.warnLine||t.ttlRisk,r=`${i}|${e.savedNote}|${t.tokens}|${t.ttlRisk}`;if(r===this.calloutSignature)return;this.calloutSignature=r,this.callout.hidden=!1,this.callout.className=`gi-callout${i?" is-warn":""}`;let o=i?`\u4E3B\u4F1A\u8BDD ${q(t.tokens)}${t.ttlRisk?" \u4E14\u7F13\u5B58\u5373\u5C06\u8FC7\u671F":" \u5DF2\u8D8A\u9884\u8B66\u7EBF"}\uFF0C\u5EFA\u8BAE\u5148\u7626\u8EAB\u6216\u6536\u53E3\u4EA4\u63A5\u3002`:e.savedNote;this.callout.innerHTML=`<span>${G(o)}</span>${i?`<span class="gi-callout-actions">
             <button class="gi-btn" type="button" data-act="compact">\u4E00\u952E /compact</button>
             <button class="gi-btn" type="button" data-act="handoff">\u751F\u6210\u6536\u53E3\u4EA4\u63A5\u5E76\u5F00\u65B0\u4F1A\u8BDD</button>
           </span>`:""}`}renderFooter(t){let e=this.usageWindow==="reset"?t.usage.sinceReset:t.usage.fiveHour,i=[this.usageWindow,e.tokens,e.cost,this.onOpenUsage?"usage":"inline"].join("|");i!==this.footerSignature&&(this.footerSignature=i,this.footer.innerHTML=`
      <div class="gi-seg-mini" role="group" aria-label="\u7528\u91CF\u7A97\u53E3">
        <button type="button" data-uw="5h"${this.usageWindow==="5h"?' class="is-active"':""}>5h</button>
        <button type="button" data-uw="reset"${this.usageWindow==="reset"?' class="is-active"':""}>\u81EA\u91CD\u7F6E</button>
      </div>
      <span class="gi-usage-num mono">${q(e.tokens)} tok \xB7 ${Te(e.cost)}</span>
      ${this.onOpenUsage?'<button class="gi-link" type="button" data-act="open-usage">\u67E5\u770B\u5B8C\u6574\u5386\u53F2 \u2197</button>':""}`)}async onClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-uw]");if(i?.dataset.uw){this.usageWindow=i.dataset.uw==="reset"?"reset":"5h",this.footerSignature="",this.lastState&&this.renderFooter(this.lastState);return}let r=e.closest("[data-act]");if(!r?.dataset.act)return;t.preventDefault();let o=r.dataset.act;if(o==="open-usage"){this.onOpenUsage?.();return}if(o==="compact"){await this.prefill("/compact \u8BF7\u538B\u7F29\u5F53\u524D\u4F1A\u8BDD\u4E0A\u4E0B\u6587\uFF1A\u4FDD\u7559\u5173\u952E\u51B3\u7B56\u3001\u5C1A\u672A\u4EA4\u4ED8\u7684\u4EFB\u52A1\u6E05\u5355\u4E0E\u95E8\u7981\u7ED3\u679C\uFF0C\u5176\u4F59\u7EC6\u8282\u4E22\u5F03\u3002");return}o==="handoff"&&await this.prefill("\u5F53\u524D\u4E3B\u4F1A\u8BDD\u4E0A\u4E0B\u6587\u5DF2\u504F\u91CD\uFF0C\u8BF7\u8F93\u51FA\u4E00\u4EFD\u7CBE\u7B80\u4EA4\u63A5\u6458\u8981\uFF08\u5DF2\u5B8C\u6210\u4E8B\u9879\u3001\u672A\u4EA4\u4ED8\u4EFB\u52A1\u3001\u95E8\u7981\u7ED3\u679C\u4E0E\u4E0B\u4E00\u6B65\u5EFA\u8BAE\uFF09\uFF0C\u65B9\u4FBF\u6211\u5F00\u542F\u65B0\u4F1A\u8BDD\u7EE7\u7EED\u3002")}async prefill(t){if(!this.adapter?.prefillOrSendPrompt){this.notify?.("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u81EA\u52A8\u9884\u586B\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u5EFA\u8BAE\u6307\u4EE4\u3002");return}try{await this.adapter.prefillOrSendPrompt(t),this.notify?.("\u5DF2\u9884\u586B\u6307\u4EE4\u5E76\u805A\u7126\u8F93\u5165\u6846 \xB7 \u6309 \u21B5 \u53D1\u9001\uFF08\u672A\u81EA\u52A8\u53D1\u9001\uFF09")}catch{this.notify?.("\u9884\u586B\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u8F93\u5165\u6307\u4EE4\u3002")}}onHover(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-tip]");if(!i?.dataset.tip)return;let r=i.dataset.tip;this.tooltip.textContent=r,this.tooltip.hidden=!1;let o=i.getBoundingClientRect(),s=this.tooltip.offsetWidth,a=this.tooltip.offsetHeight,c=o.left+o.width/2-s/2;c=Math.max(8,Math.min(window.innerWidth-s-8,c));let d=o.top-a-8;d<8&&(d=o.bottom+8),this.tooltip.style.left=`${c}px`,this.tooltip.style.top=`${d}px`}onLeave(t){let e=t.target;if(!(e instanceof HTMLElement)||!e.closest("[data-tip]"))return;let r=t.relatedTarget;r instanceof HTMLElement&&r.closest("[data-tip]")||(this.tooltip.hidden=!0)}};var Yi=32,Xi=28,Qi=96,Zi=104,tn=148,en=[.16,.5,.84],Ce=16;function F(n){return G(n)}function Wt(n){return n==="fail"?"fail":n==="warn"?"warn":n==="pass"?"pass":n==="queued"?"queued":n==="verify"?"verify":"run"}var St=class{root;adapter;onOpenFull;compact;autoFocusHotspot;orbSize;canvasEl;svg;idleEl;idleOrbBtn;idleCanvas;standbyEl;standbyText;standbyOrb;standbyToggle;hoverTip;card;cardTitle;cardPill;cardSub;cardGates;cardFiles;cardNote;cardLog;cardActions;nodeRefs=new Map;state=null;selected=null;logOpen=null;summaryOpen=null;confirmKey=null;confirmTimer;cardSignature="";filesSignature="";actionsSignature="";gatesSignature="";resizeObserver=null;frame=0;disposed=!1;standbyExpanded=!1;autoFocusKey="";constructor(t,e={}){this.root=t,this.adapter=e.adapter,this.onOpenFull=e.onOpenFull,this.compact=!!e.compact,this.autoFocusHotspot=e.autoFocusHotspot??this.compact,this.orbSize=this.compact?Xi:Yi,t.classList.add("gi-topo"),e.compact&&t.classList.add("is-compact"),t.innerHTML=`
      <div class="gi-topo-standby" data-topo-standby hidden>
        <span class="gi-standby-orb-wrap" aria-hidden="true">
          <canvas class="gi-standby-orb" width="28" height="28" data-orb data-standby-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="28"></canvas>
        </span>
        <span class="gi-standby-copy">
          <span class="gi-standby-title" data-standby-title>\u5F85\u547D \xB7 \u5C31\u7EEA\u8C03\u5EA6</span>
          <span class="gi-standby-sub" data-standby-sub>\u7B49\u5F85\u9700\u6C42</span>
        </span>
        <button class="gi-standby-toggle" type="button" data-standby-toggle aria-expanded="false" title="\u5C55\u5F00\u62D3\u6251\u753B\u5E03">\u2304</button>
      </div>
      <div class="gi-topo-canvas" data-topo-canvas tabindex="0" role="group" aria-label="\u8C03\u5EA6\u62D3\u6251">
        <svg class="gi-topo-svg" aria-hidden="true"></svg>
        <div class="gi-topo-idle" data-topo-idle hidden>
          <button class="gi-orb-node is-static is-quiet" type="button" data-orb-node="brain" aria-label="AGY \u5927\u8111 \xB7 \u968F\u65F6\u5F85\u547D">
            <span class="orb" style="--orb-size:${this.orbSize+10}px" aria-hidden="true">
              <canvas class="orb-canvas" data-orb data-idle-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-key="topo:idle" data-orb-size="${this.orbSize+10}"></canvas>
            </span>
          </button>
        </div>
      </div>
      <div class="gi-orb-hover-tip" data-orb-tip hidden role="tooltip"></div>
      <div class="gi-topo-card" data-topo-card hidden>
        <div class="gi-node-card-head">
          <span class="gi-node-card-title" data-card-title></span>
          <span class="gi-pill" data-card-pill></span>
          <span class="gi-node-card-sub mono" data-card-sub></span>
          <button class="gi-node-card-close" type="button" data-act="close-card" aria-label="\u6536\u8D77\u8282\u70B9\u5361">\xD7</button>
        </div>
        <div class="gi-node-gate-line" data-card-gates></div>
        <div class="gi-node-files" data-card-files></div>
        <div class="gi-node-note" data-card-note></div>
        <pre class="gi-log-tail mono" data-card-log hidden></pre>
        <div class="gi-node-actions" data-card-actions></div>
      </div>
      ${e.showFooter===!1?"":`<div class="gi-topo-foot">
        <span data-topo-progress></span>
        <button class="gi-btn quiet" type="button" data-act="open-full">\u5728 Agent Flow \u5C55\u5F00\u5168\u56FE \u2197</button>
      </div>`}`,this.canvasEl=t.querySelector("[data-topo-canvas]"),this.svg=t.querySelector(".gi-topo-svg"),this.idleEl=t.querySelector("[data-topo-idle]"),this.idleOrbBtn=this.idleEl.querySelector("[data-orb-node]"),this.idleCanvas=t.querySelector("[data-idle-orb]"),this.standbyEl=t.querySelector("[data-topo-standby]"),this.standbyText=t.querySelector("[data-standby-sub]"),this.standbyOrb=t.querySelector("[data-standby-orb]"),this.standbyToggle=t.querySelector("[data-standby-toggle]"),this.hoverTip=t.querySelector("[data-orb-tip]"),this.card=t.querySelector("[data-topo-card]"),this.cardTitle=t.querySelector("[data-card-title]"),this.cardPill=t.querySelector("[data-card-pill]"),this.cardSub=t.querySelector("[data-card-sub]"),this.cardGates=t.querySelector("[data-card-gates]"),this.cardFiles=t.querySelector("[data-card-files]"),this.cardNote=t.querySelector("[data-card-note]"),this.cardLog=t.querySelector("[data-card-log]"),this.cardActions=t.querySelector("[data-card-actions]"),this.canvasEl.addEventListener("click",i=>this.onCanvasClick(i)),this.canvasEl.addEventListener("mouseover",i=>this.onCanvasHover(i)),this.canvasEl.addEventListener("mouseout",i=>this.onCanvasLeave(i)),this.canvasEl.addEventListener("focusin",i=>this.onCanvasHover(i)),this.canvasEl.addEventListener("focusout",i=>this.onCanvasLeave(i)),this.card.addEventListener("click",i=>{this.onCardClick(i)}),this.standbyToggle.addEventListener("click",i=>{i.preventDefault(),i.stopPropagation(),this.standbyExpanded=!this.standbyExpanded,this.state?this.update(this.state):this.relayout()}),this.root.addEventListener("click",i=>{let r=i.target;r instanceof HTMLElement&&r.closest('[data-act="open-full"]')&&this.onOpenFull?.()}),this.canvasEl.addEventListener("keydown",i=>this.handleKey(i)),this.mountIdle(),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.relayout()),this.resizeObserver.observe(this.canvasEl)),window.addEventListener("resize",this.onWindowResize)}onWindowResize=()=>{this.relayout()};relayout(){if(this.disposed)return;let t=this.state?.nodes??[];this.canvasEl.classList.toggle("is-narrow",this.canvasEl.clientWidth<380),this.layoutNodes(t),this.scheduleEdges()}mountIdle(){ot(this.idleEl),K(this.idleCanvas,{orbState:"queued",vendor:"agy"}),ot(this.standbyEl),K(this.standbyOrb,{orbState:"queued",vendor:"agy"})}dispose(){this.disposed=!0,this.confirmTimer!==void 0&&window.clearTimeout(this.confirmTimer),this.frame!==0&&window.cancelAnimationFrame(this.frame),this.resizeObserver?.disconnect(),this.resizeObserver=null,window.removeEventListener("resize",this.onWindowResize)}update(t){if(this.disposed)return;this.state=t;let e=t.nodes,i=new Set(e.map(a=>a.id));this.selected&&!i.has(this.selected)&&(this.selected=null),this.logOpen&&!this.selected&&(this.logOpen=null);let r=e.length===0||e.length===1&&e[0]?.id==="brain",o=r&&t.lifecycle==="idle",s=o&&!this.standbyExpanded;if(this.root.classList.toggle("is-standby",o),this.root.classList.toggle("is-standby-collapsed",s),this.standbyEl.hidden=!o,this.canvasEl.hidden=s,this.standbyToggle.setAttribute("aria-expanded",String(this.standbyExpanded)),this.standbyToggle.title=this.standbyExpanded?"\u6536\u8D77\u4E3A\u5F85\u547D\u6761":"\u5C55\u5F00\u62D3\u6251\u753B\u5E03",o){let a=e[0];K(this.standbyOrb,{orbState:a?.orbState??"queued",vendor:a?.vendor??"agy"});let c=this.standbyExpanded?"\u753B\u5E03\u5DF2\u5C55\u5F00 \xB7 \u5F53\u524D\u65E0\u6D3B\u8DC3\u4EFB\u52A1":wt(t)||t.progress||"\u5F85\u547D \xB7 \u5C31\u7EEA\u8C03\u5EA6";this.standbyText.textContent!==c&&(this.standbyText.textContent=c)}if(this.canvasEl.classList.toggle("is-idle",r),this.canvasEl.classList.toggle("is-narrow",this.canvasEl.clientWidth<380),r){this.idleEl.hidden=!1;let a=e[0];K(this.idleCanvas,{orbState:a?.orbState??"queued",vendor:a?.vendor??"agy"}),this.idleOrbBtn.dataset.orbNode=a?.id||"brain"}else this.idleEl.hidden=!0;this.syncAutoFocus(e),this.syncNodes(e),this.syncCard(),this.layoutNodes(e),this.scheduleEdges(),this.syncProgress(t)}syncAutoFocus(t){if(!this.autoFocusHotspot||this.selected)return;let e=t.find(i=>i.tone==="fail"&&i.jobId)??t.find(i=>i.tone==="warn"&&i.jobId)??null;if(!e){this.autoFocusKey="";return}this.autoFocusKey!==e.id&&(this.autoFocusKey=e.id,this.selected=e.id,this.logOpen=null,this.summaryOpen=null,this.cardSignature="")}syncNodes(t){let e=new Set,i=t.length===0||t.length===1&&t[0]?.id==="brain";for(let r of t){if(i)continue;e.add(r.id);let o=[r.tone,r.orbState,r.vendor,r.pill,r.title,r.subtitle,this.selected===r.id?"1":"0"].join("|"),s=this.nodeRefs.get(r.id);if(!s){let a=document.createElement("button");a.type="button",a.className="gi-orb-node is-icon-only",a.dataset.orbNode=r.id,a.style.setProperty("--orb-size",`${this.orbSize}px`),a.setAttribute("aria-label",`${r.title} \xB7 ${r.pill}`),a.innerHTML=`${me({state:r.orbState,vendor:r.vendor,size:this.orbSize,key:`topo:${r.id}`})}<span class="gi-orb-dot" aria-hidden="true"></span>`,this.canvasEl.appendChild(a);let c=a.querySelector("canvas[data-orb]"),d=a.querySelector(".gi-orb-dot");s={button:a,canvas:c,dot:d,signature:""},this.nodeRefs.set(r.id,s),ot(a)}s.signature!==o&&(s.signature=o,K(s.canvas,{orbState:r.orbState,vendor:r.vendor,modelProvider:""}),s.dot.className=`gi-orb-dot is-${Wt(r.tone)}`,s.button.classList.toggle("is-selected",this.selected===r.id),s.button.classList.toggle("is-quiet",r.tone==="queued"),s.button.dataset.tone=r.tone,s.button.setAttribute("aria-label",`${r.title} \xB7 ${r.pill}`))}for(let[r,o]of this.nodeRefs)e.has(r)||(o.button.remove(),this.nodeRefs.delete(r))}layoutNodes(t){let e=this.compact?this.card.hidden?Qi:Zi:t.length>1?tn:140;if(t.length===0||t.length===1&&t[0]?.id==="brain")return;let r=new Map;for(let o of t){let s=r.get(o.col)??[];s.push(o),r.set(o.col,s)}for(let[o,s]of r){let a=en[Math.min(2,Math.max(0,o))]??.5;s.forEach((c,d)=>{let f=this.nodeRefs.get(c.id);if(!f)return;let m=s.length===1?.5:.3+d*(.4/(s.length-1));f.button.style.left=`${(a*100).toFixed(2)}%`,f.button.style.top=`${(e*m).toFixed(1)}px`,f.button.dataset.col=String(o),f.button.dataset.row=String(d)})}}onCanvasHover(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-orb-node]");if(!i)return;let r=i.dataset.orbNode??"",o=this.nodeById(r)??(r==="brain"?{id:"brain",col:0,row:0,title:"AGY \u5927\u8111",subtitle:"\u968F\u65F6\u5F85\u547D",pill:"\u5C31\u7EEA",tone:"queued",orbState:"queued",vendor:"agy",status:"idle",activity:"\u63D0\u51FA\u9700\u6C42\u540E\u6309\u9700\u62C6\u89E3\u8C03\u5EA6",jobId:"",gateStatus:"pending",gates:[],review:null,files:[],diffStat:"",logTail:[],note:"",summary:"",elapsedSec:0}:null);o&&this.showHoverTip(i,o)}onCanvasLeave(t){let e=t.relatedTarget;e instanceof HTMLElement&&e.closest("[data-orb-node]")&&this.canvasEl.contains(e)||this.hideHoverTip()}showHoverTip(t,e){let i=e.activity||e.note||e.subtitle;this.hoverTip.innerHTML=`
      <div class="gi-orb-tip-head">
        <strong>${F(e.title)}</strong>
        <span class="gi-pill is-${Wt(e.tone)}">${F(e.pill)}</span>
      </div>
      ${i?`<div class="gi-orb-tip-sub">${F(i)}</div>`:""}
      ${e.jobId?'<div class="gi-orb-tip-hint">\u70B9\u51FB\u5C55\u5F00\u6216\u6536\u8D77\u8282\u70B9\u8BE6\u60C5</div>':""}`,this.hoverTip.hidden=!1;let r=this.root.getBoundingClientRect(),o=t.getBoundingClientRect(),s=this.hoverTip.offsetWidth||190,a=o.left-r.left+o.width/2,c=Math.min(Math.max(a,s/2+6),Math.max(s/2+6,r.width-s/2-6)),d=o.top-r.top-8,f=d<68;this.hoverTip.classList.toggle("is-below",f),this.hoverTip.style.left=`${c.toFixed(1)}px`,this.hoverTip.style.top=f?`${(o.bottom-r.top+8).toFixed(1)}px`:`${d.toFixed(1)}px`}hideHoverTip(){this.hoverTip.hidden=!0}scheduleEdges(){this.disposed||this.frame!==0||(this.frame=window.requestAnimationFrame(()=>{this.frame=0,this.drawEdges()}))}drawEdges(){let t=this.state;if(!t)return;let e=this.canvasEl.getBoundingClientRect();if(!e.width||!e.height)return;let i=Math.round(e.width),r=Math.round(e.height);this.svg.setAttribute("width",String(i)),this.svg.setAttribute("height",String(r)),this.svg.setAttribute("viewBox",`0 0 ${i} ${r}`);let o=new Map;for(let[a,c]of this.nodeRefs){let d=c.canvas.getBoundingClientRect();o.set(a,{x:d.left-e.left+d.width/2,y:d.top-e.top+d.height/2})}let s=[];for(let a of t.edges){let c=o.get(a.from),d=o.get(a.to);if(!c||!d)continue;let f=c.x+Ce,m=d.x-Ce;if(m<=f)continue;let p=(f+m)/2,g=`M${f.toFixed(1)},${c.y.toFixed(1)} C${p.toFixed(1)},${c.y.toFixed(1)} ${p.toFixed(1)},${d.y.toFixed(1)} ${m.toFixed(1)},${d.y.toFixed(1)}`;s.push(`<path class="gi-edge is-${a.tone}" d="${g}"></path>`),(a.tone==="run"||a.tone==="verify")&&s.push(`<path class="gi-edge-flow" pathLength="100" d="${g}"></path>`)}this.svg.innerHTML=s.join("")}nodeById(t){return!t||!this.state?null:this.state.nodes.find(e=>e.id===t)??null}revealCardOnSelect=!1;onCanvasClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-orb-node]");if(!i)return;t.preventDefault(),t.stopPropagation();let r=i.dataset.orbNode??"";this.selected=this.selected===r?null:r,this.logOpen=null,this.summaryOpen=null,this.cardSignature="",this.armCancel(null),this.syncNodes(this.state?.nodes??[]),this.syncCard(),this.revealCardOnSelect=this.selected!==null}syncCard(){let t=this.nodeById(this.selected),e=this.root.classList.contains("is-standby-collapsed");if(this.card.hidden=t===null||e,!t){this.cardSignature="";return}let i=!!t.jobId,r=t.gates.map(d=>`${d.key}:${d.status}`).join(",")+`${t.review?.status??""}${t.tone}`;r!==this.gatesSignature&&(this.gatesSignature=r,this.cardGates.innerHTML=this.gatesHtml(t));let o=t.files.map(d=>`${d.path}:${d.additions}:${d.deletions}:${d.outside}`).join("|");o!==this.filesSignature&&(this.filesSignature=o,this.cardFiles.innerHTML=t.files.length?this.filesHtml(t):"");let s=[t.id,t.tone,t.status,this.logOpen===t.jobId,this.summaryOpen===t.jobId,this.confirmKey??""].join("|");s!==this.actionsSignature&&(this.actionsSignature=s,this.cardActions.innerHTML=this.actionsHtml(t,i));let a=[t.id,t.title,t.pill,t.tone,t.jobId,t.activity].join("|");a!==this.cardSignature&&(this.cardSignature=a,this.cardTitle.textContent=t.title,this.cardPill.textContent=t.pill,this.cardPill.className=`gi-pill is-${Wt(t.tone)}`,this.cardSub.textContent=t.jobId,this.cardSub.hidden=!t.jobId,this.cardNote.textContent=t.activity||t.note,this.cardNote.className=`gi-node-note${t.tone==="fail"?" is-fail":t.tone==="warn"?" is-warn":t.tone==="pass"?" is-pass":""}`),this.revealCardOnSelect&&(this.revealCardOnSelect=!1,this.card.scrollIntoView({block:"nearest"}));let c=i&&this.logOpen===t.jobId;if(this.cardLog.hidden=!c,c){let d=t.logTail.slice(-8).join(`
`)||"\uFF08\u6682\u65E0\u65E5\u5FD7\u8F93\u51FA\uFF09";if(this.cardLog.textContent!==d){let f=this.cardLog.scrollTop;this.cardLog.textContent=d,this.cardLog.scrollTop=f}}}gatesHtml(t){if(t.gates.length===0)return t.review?`<span class="gi-review is-${t.review.status}">${F(t.review.summary||"\u8DE8\u5F15\u64CE\u5BA1\u67E5")}</span>`:"";let e={pass:"\u2713",fail:"\u2715",warn:"!",pending:"\u2026",missing:"\u2013"},i=t.gates.map(o=>`<span class="gi-gate-pill is-${o.status}">${e[o.status]??"\u2013"} ${F(o.label)}</span>`).join(""),r="";if(t.review){let o=t.review.status==="approved"?`${t.review.implementer} \u5B9E\u65BD \xB7 ${t.review.reviewer} \u8DE8\u5BA1\u901A\u8FC7`:t.review.status==="rejected"?`${t.review.implementer} \u5B9E\u65BD \xB7 ${t.review.reviewer} \u8DE8\u5BA1\u6253\u56DE`:`${t.review.implementer} \u5B9E\u65BD \xB7 \u5F85 ${t.review.reviewer} \u8DE8\u5BA1`;r=`<span class="gi-review is-${t.review.status}">${F(o)}</span>`}return i+r}filesHtml(t){return t.files.map(e=>`<button class="gi-file-chip${e.outside?" is-outside":""}" type="button" data-file="${F(e.path)}" title="\u5728\u53F3\u4FA7\u6253\u5F00 ${F(e.path)} \u7684 Diff"><span class="gi-fpath">${F(e.path)}</span><span class="gi-add">+${e.additions}</span><span class="gi-del">-${e.deletions}</span>${e.outside?"<span>!</span>":""}</button>`).join("")}actionsHtml(t,e){if(!e)return`<span class="gi-track-tag is-brain">\u5927\u8111\u51B3\u7B56</span>
        <button class="gi-btn" type="button" data-act="takeover" data-job="${F(t.jobId)}">\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D</button>`;let i=t.tone==="run"||t.tone==="verify"||t.tone==="warn"||t.tone==="fail",r=this.confirmKey===`cancel:${t.jobId}`,o=[];return i?(o.push('<span class="gi-track-tag is-zero">0 Token \u76F4\u8FDE</span>'),o.push(`<button class="gi-btn" type="button" data-act="log" data-job="${F(t.jobId)}">${this.logOpen===t.jobId?"\u6536\u8D77\u65E5\u5FD7\u5C3E":"\u67E5\u770B\u65E5\u5FD7\u5C3E"}</button>`),t.tone!=="run"&&t.tone!=="verify"&&(o.push('<span class="gi-track-tag is-brain">\u5927\u8111\u9884\u586B</span>'),o.push(`<button class="gi-btn" type="button" data-act="takeover" data-job="${F(t.jobId)}">\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D</button>`)),o.push(`<button class="gi-btn${r?" is-armed":""}" type="button" data-act="cancel" data-job="${F(t.jobId)}">${r?"\u786E\u8BA4\u4E2D\u6B62?":"\u4E2D\u6B62"}</button>`),t.tone!=="run"&&t.tone!=="verify"&&o.push('<span class="gi-node-hint">\u4E2D\u6B62\u9700 1.5s \u5185\u4E8C\u6B21\u70B9\u51FB\u786E\u8BA4</span>')):(o.push('<span class="gi-track-tag is-zero">0 Token \u76F4\u8FDE</span>'),o.push(`<button class="gi-btn" type="button" data-act="summary" data-job="${F(t.jobId)}">${this.summaryOpen===t.jobId?"\u6536\u8D77\u4EA7\u51FA\u7B80\u62A5":"\u4EA7\u51FA\u7B80\u62A5"}</button>`),o.push('<span class="gi-node-hint">\u70B9\u51FB\u6587\u4EF6\u82AF\u7247\u6253\u5F00 Diff</span>')),this.summaryOpen===t.jobId&&o.push(`<div class="gi-node-note is-pass">${F(t.summary||t.activity||"\u8BE5\u8282\u70B9\u5DF2\u5B8C\u6210\u5168\u90E8\u9A8C\u6536\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002")}</div>`),o.join("")}async onCardClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-file]");if(i?.dataset.file){t.preventDefault();let c=i.dataset.file;if(this.adapter?.openFileDiff)try{await this.adapter.openFileDiff(c)}catch{}return}let r=e.closest("[data-act]");if(!r?.dataset.act)return;t.preventDefault(),t.stopPropagation();let o=r.dataset.act,s=r.dataset.job??"",a=this.nodeById(this.selected);if(o==="close-card"){this.selected=null,this.logOpen=null,this.syncNodes(this.state?.nodes??[]),this.syncCard();return}if(o==="log"){if(!a)return;if(this.logOpen=this.logOpen===s?null:s,this.logOpen&&this.adapter)try{let c=await this.adapter.getJobDetails(s),d=[c?.stdout_tail,c?.stderr_tail].filter(f=>!!f).join(`
`).split(/\r?\n/).filter(Boolean);d.length&&(a.logTail=d.slice(-8))}catch{}this.syncCard();return}if(o==="summary"){this.summaryOpen=this.summaryOpen===s?null:s,this.syncCard();return}if(o==="cancel"){let c=`cancel:${s}`;if(this.confirmKey!==c){this.armCancel(c),this.syncCard();return}if(this.armCancel(null),this.adapter)try{await this.adapter.cancelJob(s)}catch{await this.reload()}await this.reload();return}if(o==="takeover"){let c=a?.title??s,d=`\u8BF7\u63A5\u7BA1\u4EFB\u52A1 ${s||c}\uFF1A\u8BFB\u53D6\u5B83\u7684\u65E5\u5FD7\u5C3E\u4E0E\u56DB\u9879\u95E8\u7981\u7ED3\u679C\uFF0C\u5B9A\u4F4D\u6839\u56E0\uFF0C\u7ED9\u51FA\u4FEE\u590D\u65B9\u6848\u5E76\u5728\u539F\u5206\u652F\u5185\u5B9E\u73B0\u540E\u91CD\u65B0\u8DD1\u95E8\u7981\u3002`;if(this.adapter?.prefillOrSendPrompt)try{await this.adapter.prefillOrSendPrompt(d)}catch{}return}}async reload(){if(this.adapter)try{let t=await this.adapter.fetchState();t&&this.update(t)}catch{}}armCancel(t){this.confirmTimer!==void 0&&window.clearTimeout(this.confirmTimer),this.confirmTimer=void 0,this.confirmKey=t,t&&(this.confirmTimer=window.setTimeout(()=>{this.confirmKey=null,this.confirmTimer=void 0,this.syncCard()},1500))}syncProgress(t){let e=this.root.querySelector("[data-topo-progress]");e&&e.textContent!==t.progress&&(e.textContent=t.progress)}handleKey(t){let e=this.state;if(!e)return!1;let i=e.nodes;if(t.key==="Escape")return this.logOpen?(this.logOpen=null,this.syncCard(),!0):this.selected?(this.selected=null,this.syncNodes(i),this.syncCard(),!0):!1;if(i.length===0)return!1;let r=t.key==="ArrowRight"?[1,0]:t.key==="ArrowLeft"?[-1,0]:t.key==="ArrowDown"?[0,1]:t.key==="ArrowUp"?[0,-1]:null;if(!r){if(t.key==="Enter"&&this.selected){let s=this.nodeById(this.selected);if(s?.jobId&&(s.tone==="run"||s.tone==="verify"))return t.preventDefault(),this.logOpen=this.logOpen===s.jobId?null:s.jobId,this.syncCard(),!0;if(s?.jobId)return t.preventDefault(),this.summaryOpen=this.summaryOpen===s.jobId?null:s.jobId,this.syncCard(),!0}return!1}t.preventDefault();let o=this.nodeById(this.selected);if(!o)this.selected=i[0]?.id??null;else{let s=o.col,a=o.row,c=null,d=Number.POSITIVE_INFINITY;for(let f of i){if(f.id===o.id)continue;let m=f.col-s,p=f.row-a;if(r[0]!==0&&(m===0||Math.sign(m)!==Math.sign(r[0]))||r[1]!==0&&(p===0||Math.sign(p)!==Math.sign(r[1])))continue;let g=r[0]!==0?Math.abs(m)*10+Math.abs(p)*3:Math.abs(p)*10+Math.abs(m)*3;g<d&&(d=g,c=f)}c&&(this.selected=c.id)}return this.logOpen=null,this.summaryOpen=null,this.armCancel(null),this.syncNodes(i),this.syncCard(),!0}focusCanvas(){this.canvasEl.focus({preventScroll:!0})}};var Ee={coarse:"\u7C97",balanced:"\u5747\u8861",fine:"\u7EC6"},nn={coarse:"\u7C97",balanced:"\u5747",fine:"\u7EC6"},Yt=["balanced","fine","coarse"],rn={coarse:"\u5F3A\u8026\u5408\u4EFB\u52A1\u4EA4\u7ED9\u5355\u4E2A\u6267\u884C\u5668\u7AEF\u5230\u7AEF\u5B8C\u6210",balanced:"\u6309\u6A21\u5757\u3001\u524D\u540E\u7AEF\u4E0E\u5BA1\u67E5\u81EA\u7136\u8FB9\u754C\u62C6\u5206",fine:"\u62C6\u6210\u6700\u5C0F\u72EC\u7ACB\u6539\u52A8\uFF0C\u6700\u5927\u5316\u5E76\u884C\u4E0E\u77ED\u4E0A\u4E0B\u6587"},on={tripped:"failed",warn:"stalled",running:"executing",done:"completed",idle:"queued"};function sn(n){let t=Math.max(0,Math.round(n));return t<=0?"\u23F1 \u5DF2\u8FC7\u671F":`\u23F1 ${Math.floor(t/60)}m${String(t%60).padStart(2,"0")}s`}var Ct=class{root;options;adapter;mode;state=null;open;granularity="balanced";granMenuOpen=!1;settingsOpen=!1;embeddedView;lastLifecycle="";themeToggling=!1;pollTimer;slowTimer;polling=!1;destroyed=!1;onVisibility=()=>this.schedule();onResize=()=>this.syncNarrow();resizeObserver=null;syncNarrow(){let t=this.root.getBoundingClientRect().width||window.innerWidth;this.root.classList.toggle("is-narrow",t<560)}bar;pulseEl;pulseTextEl;pulseOrb;gaugeEl;ctxLabelEl;segbarEl;cacheLabelEl;narrowCacheEl;cacheDotEl;ttlEl;quickEl;granEl;granFullEl;granShortEl;granMenu;drawer;drawerBody;drawerFooter;settings;gearBtn;scopeEl;toast;fullBtn;toggleBtn=null;telemetryHost=null;telemetryMounted=!1;topo=null;ledger=null;topoHost=null;ledgerHost=null;toastTimer;gleamTimer;constructor(t,e){this.root=t,this.options=e,this.adapter=e.adapter,this.mode=e.mode,e.projectRoot&&(this.root.dataset.projectRoot=e.projectRoot),this.open=e.mode==="embedded"||!!e.startOpen,this.embeddedView=e.embeddedView??"cockpit",this.build(),this.bind(),this.update(Xt()),this.options.manualPolling||(this.refresh(),this.schedule())}build(){let t=this.root;t.classList.add("gi-cockpit",`is-${this.mode}`),this.mode==="embedded"?t.innerHTML=`
        <div class="gi-embedded-shell">
          <div class="gi-bar is-embedded" data-bar>
            <div class="gi-group">
              <button class="gi-pill gi-pulse" type="button" data-pulse aria-label="\u6267\u884C\u8109\u51B2">
                <canvas class="gi-orb-16" width="16" height="16" data-pulse-orb data-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="16" aria-hidden="true"></canvas>
                <span class="gi-text" data-pulse-text>\u5C31\u7EEA</span>
              </button>
            </div>
            <div class="gi-group is-gauge-slot" hidden>
              <button class="gi-pill mono gi-center" type="button" data-gauge hidden>
                <span data-ctx-label>CTX \u2014</span>
                <span class="gi-mini-gauge" data-segbar></span>
                <span class="gi-narrow-cache" data-narrow-cache>\xB7 \u2014</span>
                <span class="gi-sep gi-wide">\xB7</span>
                <span class="gi-wide" data-cache-label>\u7F13\u5B58 \u2014</span>
                <span class="gi-cache-dot" data-cache-dot hidden></span>
                <span class="gi-ttl-chip" data-ttl hidden></span>
              </button>
            </div>
            <div class="gi-group right">
              <button class="gi-quick" type="button" data-quick hidden></button>
              <div class="gi-gran-wrap">
                <button class="gi-pill" type="button" data-gran title="\u5207\u6362\u4EFB\u52A1\u62C6\u5206\u7C92\u5EA6\uFF080 Token \u76F4\u5199 config.json\uFF09">
                  <span data-gran-full>\u7C92\u5EA6 \xB7 \u5747\u8861 \u25BE</span>
                  <span class="gi-gran-short" data-gran-short>\u5747 \u25BE</span>
                </button>
                <div class="gi-gran-menu" data-gran-menu hidden></div>
              </div>
              <button class="gi-gear" type="button" data-gear title="\u5FEB\u6377\u8BBE\u7F6E">\u2699</button>
              <button class="gi-icon-btn" type="button" data-full title="\u5728\u5B8C\u6574 Agent Flow \u4E2D\u67E5\u770B" hidden>\u2197</button>
            </div>
          </div>
          <div class="gi-page" data-drawer-body>
            <div class="gi-page-topo" data-page-topo></div>
            <div class="gi-page-telemetry" data-page-telemetry>
              <div class="gi-page-monitor" data-page-monitor></div>
            </div>
          </div>
          <div class="gi-inline-foot" data-drawer-footer></div>
          <div class="gi-settings" data-settings hidden></div>
        </div>
        <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`:t.innerHTML=`
        <div class="gi-dock">
          <div class="gi-drawer" data-drawer hidden>
            <div class="gi-drawer-head">
              <div class="gi-head-left">
                <span class="gi-drawer-title">GeminIron \xB7 \u8C03\u5EA6\u62D3\u6251\u4E0E\u4E0A\u4E0B\u6587</span>
              </div>
              <div class="gi-head-right">
                <span class="mono gi-scope" data-scope></span>
                <button class="gi-gear" type="button" data-gear title="\u5FEB\u6377\u8BBE\u7F6E">\u2699</button>
                <button class="gi-close" type="button" data-close aria-label="\u5173\u95ED\u62BD\u5C49">\xD7</button>
              </div>
              <div class="gi-settings" data-settings hidden></div>
            </div>
            <div class="gi-drawer-body" data-drawer-body>
              <div class="gi-page-topo" data-page-topo></div>
              <div class="gi-page-telemetry" data-page-telemetry>
                <div class="gi-page-ledger" data-page-ledger></div>
                <div class="gi-page-monitor" data-page-monitor></div>
              </div>
            </div>
            <div class="gi-drawer-foot" data-drawer-footer></div>
          </div>
          <div class="gi-bar" data-bar>
            <div class="gi-group">
              <button class="gi-pill gi-pulse" type="button" data-pulse aria-label="\u6267\u884C\u8109\u51B2">
                <canvas class="gi-orb-16" width="16" height="16" data-pulse-orb data-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-size="16" aria-hidden="true"></canvas>
                <span class="gi-text" data-pulse-text>\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026</span>
              </button>
            </div>
            <div class="gi-group">
              <button class="gi-pill mono gi-center" type="button" data-gauge title="\u67E5\u770B\u4E0A\u4E0B\u6587\u4E0E\u7701 Token \u8D26\u672C">
                <span data-ctx-label>CTX \u2014</span>
                <span class="gi-mini-gauge" data-segbar></span>
                <span class="gi-narrow-cache" data-narrow-cache>\xB7 \u2014</span>
                <span class="gi-sep gi-wide">\xB7</span>
                <span class="gi-wide" data-cache-label>\u7F13\u5B58 \u2014</span>
                <span class="gi-cache-dot" data-cache-dot hidden></span>
                <span class="gi-ttl-chip" data-ttl hidden></span>
              </button>
            </div>
            <div class="gi-group right">
              <button class="gi-quick" type="button" data-quick hidden></button>
              <div class="gi-gran-wrap">
                <button class="gi-pill" type="button" data-gran title="\u5207\u6362\u4EFB\u52A1\u62C6\u5206\u7C92\u5EA6\uFF080 Token \u76F4\u5199 config.json\uFF09">
                  <span data-gran-full>\u7C92\u5EA6 \xB7 \u5747\u8861 \u25BE</span>
                  <span class="gi-gran-short" data-gran-short>\u5747 \u25BE</span>
                </button>
                <div class="gi-gran-menu" data-gran-menu hidden></div>
              </div>
              <button class="gi-gear" type="button" data-gear title="\u5FEB\u6377\u8BBE\u7F6E">\u2699</button>
              <button class="gi-icon-btn" type="button" data-full title="\u6253\u5F00\u5B8C\u6574 Agent Flow">\u2197</button>
            </div>
          </div>
        </div>
        <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`;let e=i=>t.querySelector(i);this.bar=e("[data-bar]"),this.pulseEl=e("[data-pulse]"),this.pulseTextEl=e("[data-pulse-text]"),this.pulseOrb=e("[data-pulse-orb]"),this.gaugeEl=e("[data-gauge]"),this.ctxLabelEl=e("[data-ctx-label]"),this.segbarEl=e("[data-segbar]"),this.cacheLabelEl=e("[data-cache-label]"),this.narrowCacheEl=e("[data-narrow-cache]"),this.cacheDotEl=e("[data-cache-dot]"),this.ttlEl=e("[data-ttl]"),this.quickEl=e("[data-quick]"),this.granEl=e("[data-gran]"),this.granFullEl=e("[data-gran-full]"),this.granShortEl=e("[data-gran-short]"),this.granMenu=e("[data-gran-menu]"),this.drawerBody=e("[data-drawer-body]"),this.drawerFooter=e("[data-drawer-footer]"),this.settings=e("[data-settings]"),this.gearBtn=e("[data-gear]"),this.scopeEl=t.querySelector("[data-scope]")??document.createElement("span"),this.toast=e("[data-toast]"),this.fullBtn=e("[data-full]"),this.drawer=t.querySelector("[data-drawer]")??e(".gi-embedded-shell"),this.toggleBtn=t.querySelector("[data-toggle-view]"),this.telemetryHost=t.querySelector("[data-page-monitor]"),this.options.fullPanelLabel&&(this.fullBtn.title=this.options.fullPanelLabel),this.fullBtn.hidden=!(this.options.showFullPanel??this.mode==="drawer"),this.granMenu.innerHTML=["coarse","balanced","fine"].map(i=>`<button class="gi-gran-opt" type="button" data-gran-opt="${i}"><strong>${i==="coarse"?"\u7C97\u7C92\u5EA6 (Coarse)":i==="balanced"?"\u5747\u8861 (Balanced)":"\u7EC6\u7C92\u5EA6 (Fine)"}</strong><span>${G(rn[i])}</span></button>`).join(""),this.settings.innerHTML=an(),this.ensureTopoHost(),this.mode==="drawer"&&this.ensureLedgerHost(),this.mountTelemetry(),ot(t)}bind(){this.pulseEl.addEventListener("click",()=>{if(this.mode==="embedded"){this.scrollToTopo();return}this.toggleDrawer()}),this.pulseEl.addEventListener("mouseenter",()=>this.showPulseTip()),this.pulseEl.addEventListener("mouseleave",()=>this.hidePulseTip()),this.gaugeEl.addEventListener("click",()=>this.scrollToTelemetry()),this.cacheDotEl.addEventListener("click",t=>{t.stopPropagation(),this.scrollToTelemetry()}),this.ttlEl.addEventListener("click",t=>{t.stopPropagation(),this.scrollToTelemetry()}),this.quickEl.addEventListener("click",()=>{this.quickAction()}),this.granEl.addEventListener("click",t=>{t.stopPropagation(),this.granMenuOpen=!this.granMenuOpen,this.granMenu.hidden=!this.granMenuOpen}),this.granMenu.addEventListener("click",t=>{let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-gran-opt]");i?.dataset.granOpt&&this.setGranularity(i.dataset.granOpt)}),this.gearBtn.addEventListener("click",t=>{t.stopPropagation(),this.settingsOpen=!this.settingsOpen,this.settings.hidden=!this.settingsOpen,this.gearBtn.classList.toggle("is-open",this.settingsOpen)}),this.settings.addEventListener("click",t=>{this.onSettingsClick(t)}),this.root.querySelector("[data-refresh]")?.addEventListener("click",t=>{t.stopPropagation(),this.root.classList.add("is-refreshing"),window.setTimeout(()=>this.root.classList.remove("is-refreshing"),700),this.options.onRefresh?.(),this.refresh()}),this.root.querySelector("[data-close]")?.addEventListener("click",()=>this.closeDrawer()),this.fullBtn.addEventListener("click",()=>this.openFullPanel()),this.toggleBtn?.addEventListener("click",()=>{let t=this.embeddedView==="cockpit"?"nodes":"cockpit";this.embeddedView=t,this.options.onToggleMode?.(t),this.toggleBtn?.setAttribute("aria-pressed",String(t==="nodes"))}),this.root.addEventListener("keydown",t=>this.handleKey(t)),this.root.addEventListener("click",t=>{let e=t.target;e instanceof HTMLElement&&e.closest("[data-open-full]")&&this.openFullPanel()}),document.addEventListener("keydown",this.onDocumentKey),document.addEventListener("visibilitychange",this.onVisibility),window.addEventListener("resize",this.onResize),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.syncNarrow()),this.resizeObserver.observe(this.root)),this.syncNarrow(),this.root.addEventListener("click",t=>{let e=t.target;e instanceof HTMLElement&&(this.granMenuOpen&&!e.closest(".gi-gran-wrap")&&(this.granMenuOpen=!1,this.granMenu.hidden=!0),this.settingsOpen&&!e.closest("[data-settings]")&&!e.closest("[data-gear]")&&(this.settingsOpen=!1,this.settings.hidden=!0,this.gearBtn.classList.remove("is-open")))})}onDocumentKey=t=>{if(this.mode!=="drawer"||this.destroyed)return;if((t.metaKey||t.ctrlKey)&&t.shiftKey){if(t.key==="g"||t.key==="G"){t.preventDefault(),this.toggleDrawer();return}if(t.code==="Period"||t.key==="."||t.key===">"){t.preventDefault();let i=Yt[(Yt.indexOf(this.granularity)+1)%Yt.length];this.setGranularity(i);return}}if(t.key==="Escape"){if(this.settingsOpen){this.settingsOpen=!1,this.settings.hidden=!0,this.gearBtn.classList.remove("is-open");return}if(this.granMenuOpen){this.granMenuOpen=!1,this.granMenu.hidden=!0;return}this.open&&this.closeDrawer()}};handleKey(t){this.topo&&this.topo.handleKey(t)&&t.stopPropagation()}schedule(){if(this.destroyed||this.options.manualPolling)return;if(this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.pollTimer=void 0,this.slowTimer=void 0,document.hidden){this.slowTimer=window.setTimeout(()=>{this.refresh()},Math.max(this.options.pollMs??2500,1e4));return}let t=this.options.pollMs??2500;this.pollTimer=window.setTimeout(()=>{this.refresh()},t)}async refresh(){if(!(this.destroyed||this.polling)){this.polling=!0;try{let t=await this.adapter.fetchState();t?this.update(t):this.update(Xt())}catch{this.markDegraded()}finally{this.polling=!1,this.schedule()}}}markDegraded(){this.bar.classList.add("is-degraded"),this.pulseTextEl.textContent!=="\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026"&&(this.pulseTextEl.textContent="\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026"),K(this.pulseOrb,{orbState:"queued",vendor:"agy"})}update(t){this.destroyed||(this.state=t,this.granularity=t.granularity,this.syncTheme(t),this.renderBar(t),this.renderBody(t),this.maybeGleam(t))}syncTheme(t){if(this.themeToggling)return;let e=t.context.settings?.theme,i=typeof e=="string"?e.trim().toLowerCase():"";i==="light"||i==="dark"?this.root.dataset.theme=i:delete this.root.dataset.theme;let r=this.settings?.querySelector('[data-setting="theme"]');if(r){let o=i==="dark";r.setAttribute("aria-checked",String(o)),r.classList.toggle("is-on",o)}}renderBar(t){this.bar.classList.toggle("is-degraded",t.degraded),this.bar.classList.toggle("is-coexist",!1),this.bar.classList.toggle("is-flowing",t.lifecycle==="running"),this.pulseEl.dataset.tone=t.lifecycle,this.pulseEl.className=`gi-pill gi-pulse is-${t.lifecycle}`,this.pulseTextEl.textContent!==t.pulseText&&(this.pulseTextEl.textContent=t.pulseText),K(this.pulseOrb,{orbState:on[t.lifecycle]??"queued",vendor:t.lifecycle==="done"?"codex":"agy"});let e=t.context,i=e.tokens>=e.warnLine||e.cacheHit!==null&&e.cacheHit<60?"bad":e.cacheHit!==null&&e.cacheHit<80?"warn":"";this.gaugeEl.className=`gi-pill mono gi-center${i?` is-${i}`:""}`,it(this.ctxLabelEl,`CTX ${Math.round(e.usedPct)}%`),it(this.cacheLabelEl,`\u7F13\u5B58 ${e.cacheHit===null?"\u2014":`${Math.round(e.cacheHit)}%`}`),it(this.narrowCacheEl,`\u7F13\u5B58 ${e.cacheHit===null?"\u2014":`${Math.round(e.cacheHit)}%`}`);let r=Math.max(0,Math.min(8,Math.round(e.usedPct/100*8))),o=Array.from({length:8},(a,c)=>{let d=c<r;return`<i class="${d?"on":""}${d&&i?` ${i}`:""}"></i>`}).join("");this.segbarEl.innerHTML!==o&&(this.segbarEl.innerHTML=o),this.cacheDotEl.hidden=!e.cacheDrop,this.ttlEl.hidden=!e.ttlRisk,e.ttlRisk&&it(this.ttlEl,sn(e.ttlLeftSec)),this.ttlEl.classList.toggle("is-dead",e.ttlLeftSec<=0);let s=this.quickActionFor(t);this.quickEl.hidden=!s,s&&(this.quickEl.textContent=s.label,this.quickEl.className=`gi-quick is-${s.kind}`),it(this.granFullEl,`\u7C92\u5EA6 \xB7 ${Ee[this.granularity]} \u25BE`),it(this.granShortEl,`${nn[this.granularity]} \u25BE`);for(let a of this.granMenu.querySelectorAll("[data-gran-opt]"))a.classList.toggle("is-selected",a.dataset.granOpt===this.granularity);this.scopeEl&&it(this.scopeEl,`${t.projectName||"geminiron"} \xB7 ${this.granularity}`),this.root.classList.toggle("is-embedded-nodes",this.embeddedView==="nodes")}renderBody(t){if(this.mode==="drawer"){if(this.drawer.hidden=!this.open,!this.open)return}else if(this.embeddedView==="nodes")return;if(this.mode==="embedded"&&(this.drawer.hidden=!1),this.topo?.update(t),this.ledger?.update(t),this.mode==="embedded")this.drawerFooter.innerHTML!==""&&(this.drawerFooter.innerHTML="");else if(this.drawerFooter){let e=wt(t),i=`<span>${G(e||t.progress||"\u5F85\u547D \xB7 \u5C31\u7EEA\u8C03\u5EA6")}</span><button class="gi-btn quiet" type="button" data-open-full>\u6253\u5F00\u5B8C\u6574 Agent Flow \u2197</button>`;this.drawerFooter.innerHTML!==i&&(this.drawerFooter.innerHTML=i)}}ensureTopoHost(){if(this.topoHost)return this.topoHost;let e=this.root.querySelector("[data-page-topo]");return e||(e=document.createElement("div"),e.dataset.pageTopo="",this.drawerBody.prepend(e)),this.topoHost=e,this.topo=new St(e,{adapter:this.adapter,compact:this.mode==="embedded",showFooter:!1,autoFocusHotspot:!0,onOpenFull:()=>this.openFullPanel()}),e}ensureLedgerHost(){if(this.ledgerHost)return this.ledgerHost;let t=this.root.querySelector("[data-page-ledger]");return t||(t=document.createElement("div"),t.dataset.pageLedger="",this.telemetryHost?.prepend(t)),this.ledgerHost=t,this.ledger=new Tt(t,{adapter:this.adapter,compact:this.mode==="embedded",notify:e=>this.showToast(e),onOpenUsage:this.mode==="drawer"?()=>this.openFullPanel():void 0}),t}mountTelemetry(){this.telemetryMounted||!this.telemetryHost||this.options.mountTelemetry&&(this.telemetryMounted=!0,this.options.mountTelemetry(this.telemetryHost))}refreshTelemetryMount(){this.mountTelemetry()}scrollToTopo(){this.topoHost?.scrollIntoView({block:"start",behavior:"smooth"})}scrollToTelemetry(){this.telemetryHost?.scrollIntoView({block:"start",behavior:"smooth"})}maybeGleam(t){t.lifecycle==="done"&&this.lastLifecycle!=="done"&&(this.bar.classList.remove("is-gleam"),this.bar.offsetWidth,this.bar.classList.add("is-gleam"),this.gleamTimer!==void 0&&window.clearTimeout(this.gleamTimer),this.gleamTimer=window.setTimeout(()=>this.bar.classList.remove("is-gleam"),620)),this.lastLifecycle=t.lifecycle}quickActionFor(t){return t.lifecycle==="tripped"?{kind:"takeover",label:"\u63A5\u7BA1",act:"takeover"}:t.context.ttlRisk||t.context.tokens>=t.context.warnLine?{kind:"compact",label:"/compact",act:"compact"}:t.lifecycle==="warn"?{kind:"takeover",label:"\u63A5\u7BA1",act:"takeover"}:null}async quickAction(){if(!this.state)return;let t=this.quickActionFor(this.state);if(!t)return;if(t.act==="compact"){await this.prefill("/compact \u8BF7\u538B\u7F29\u5F53\u524D\u4F1A\u8BDD\u4E0A\u4E0B\u6587\uFF1A\u4FDD\u7559\u5173\u952E\u51B3\u7B56\u3001\u5C1A\u672A\u4EA4\u4ED8\u7684\u4EFB\u52A1\u6E05\u5355\u4E0E\u95E8\u7981\u7ED3\u679C\uFF0C\u5176\u4F59\u7EC6\u8282\u4E22\u5F03\u3002");return}let i=this.state.hotspot?.jobId??"";await this.prefill(`\u8BF7\u63A5\u7BA1\u4EFB\u52A1 ${i}\uFF1A\u8BFB\u53D6\u5B83\u7684\u65E5\u5FD7\u5C3E\u4E0E\u56DB\u9879\u95E8\u7981\u7ED3\u679C\uFF0C\u5B9A\u4F4D\u6839\u56E0\uFF0C\u7ED9\u51FA\u4FEE\u590D\u65B9\u6848\u5E76\u5728\u539F\u5206\u652F\u5185\u5B9E\u73B0\u540E\u91CD\u65B0\u8DD1\u95E8\u7981\u3002`)}async prefill(t){if(!this.adapter.prefillOrSendPrompt){this.showToast("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u81EA\u52A8\u9884\u586B\uFF0C\u8BF7\u624B\u52A8\u8F93\u5165\u5EFA\u8BAE\u6307\u4EE4\u3002");return}try{await this.adapter.prefillOrSendPrompt(t),this.showToast("\u5DF2\u9884\u586B\u6307\u4EE4\u5E76\u805A\u7126\u8F93\u5165\u6846 \xB7 \u6309 \u21B5 \u53D1\u9001\uFF08\u672A\u81EA\u52A8\u53D1\u9001\uFF09"),this.mode==="drawer"&&this.closeDrawer()}catch{this.showToast("\u9884\u586B\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u8F93\u5165\u6307\u4EE4\u3002")}}async setGranularity(t){if(t===this.granularity){this.granMenuOpen=!1,this.granMenu.hidden=!0;return}this.granularity=t,this.granMenuOpen=!1,this.granMenu.hidden=!0,this.state&&(this.state={...this.state,granularity:t}),this.renderBar(this.state??Xt());try{await this.adapter.setGranularity(t),this.showToast(`\u7C92\u5EA6\u5DF2\u5207\u6362\u4E3A\u300C${Ee[t]}\u300D\xB7 0 Token \u5373\u65F6\u751F\u6548`)}catch{this.showToast("\u7C92\u5EA6\u5207\u6362\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002")}this.refresh()}async onSettingsClick(t){let e=t.target;if(!(e instanceof HTMLElement))return;let i=e.closest("[data-setting]");if(i?.dataset.setting){let o=i.dataset.setting,s=i.getAttribute("aria-checked")!=="true";i.setAttribute("aria-checked",String(s)),i.classList.toggle("is-on",s);try{if(o==="coexist")this.bar.classList.toggle("is-coexist",s),await this.adapter.updateMonitorSettings({coexist_compact:s});else if(o==="ttl")await this.adapter.updateMonitorSettings({ttl_countdown:s});else if(o==="theme"){let a=s?"dark":"light";this.root.dataset.theme=a,this.themeToggling=!0;try{await this.adapter.updateMonitorSettings({theme:a})}finally{this.themeToggling=!1}}}catch{this.showToast("\u8BBE\u7F6E\u540C\u6B65\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002")}return}let r=e.closest("[data-thresh]");if(r?.dataset.thresh){let o=Number(r.dataset.thresh);if(!Number.isFinite(o))return;for(let s of this.settings.querySelectorAll("[data-thresh]"))s.classList.toggle("is-active",s===r);try{await this.adapter.updateMonitorSettings({compact_warn_tokens:o}),this.showToast(`\u9884\u8B66\u7EBF\u5DF2\u66F4\u65B0\u4E3A ${Math.round(o/1e3)}K \xB7 0 Token \u76F4\u5199\u8BBE\u7F6E`),this.refresh()}catch{this.showToast("\u9884\u8B66\u7EBF\u66F4\u65B0\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002")}}}openFullPanel(){if(this.adapter.openFullPanel){this.adapter.openFullPanel("agent_flow");return}this.showToast("\u5F53\u524D\u5BBF\u4E3B\u672A\u5F00\u653E\u5B8C\u6574\u9762\u677F\u3002")}setProjectRoot(t){this.destroyed||(t?this.root.dataset.projectRoot=t:delete this.root.dataset.projectRoot)}toggleDrawer(){this.open?this.closeDrawer():this.openDrawer()}openDrawer(){this.open=!0,this.state&&(this.renderBar(this.state),this.renderBody(this.state)),window.setTimeout(()=>this.topo?.focusCanvas(),0)}closeDrawer(){this.open=!1,this.settingsOpen=!1,this.settings.hidden=!0,this.gearBtn.classList.remove("is-open"),this.granMenuOpen=!1,this.granMenu.hidden=!0,this.drawer.hidden=!0,this.state&&this.renderBar(this.state)}showPulseTip(){this.state&&this.showToast(this.state.pulseTip||this.state.pulseText)}hidePulseTip(){this.toast&&!this.toast.dataset.sticky&&(this.toast.hidden=!0)}showToast(t){t&&(this.toast.textContent=t,this.toast.hidden=!1,this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.toastTimer=window.setTimeout(()=>{this.toast.hidden=!0},2400))}setEmbeddedView(t){this.mode!=="embedded"||this.embeddedView===t||(this.embeddedView=t,this.toggleBtn?.setAttribute("aria-pressed",String(t==="nodes")),this.root.classList.toggle("is-nodes",t==="nodes"),this.root.classList.toggle("is-embedded-nodes",t==="nodes"),t==="cockpit"&&this.state&&this.renderBody(this.state))}dispose(){this.destroyed=!0,this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.gleamTimer!==void 0&&window.clearTimeout(this.gleamTimer),document.removeEventListener("keydown",this.onDocumentKey),document.removeEventListener("visibilitychange",this.onVisibility),window.removeEventListener("resize",this.onResize),this.resizeObserver?.disconnect(),this.resizeObserver=null,this.topo?.dispose(),this.ledger?.dispose()}};function it(n,t){n.textContent!==t&&(n.textContent=t)}function an(){return`
    <div class="gi-settings-title">\u5FEB\u6377\u8BBE\u7F6E \xB7 0 Token \u5373\u65F6\u751F\u6548</div>
    <div class="gi-settings-row">
      <div><strong>\u5171\u5B58\u7CBE\u7B80\u6A21\u5F0F</strong><span>\u9690\u85CF L1 \u4E2D\u533A\u91CD\u590D\u6CB9\u8868\uFF0C\u4E0E\u5176\u5B83\u4EEA\u8868\u96F6\u51B2\u7A81</span></div>
      <button class="gi-switch" type="button" role="switch" aria-checked="false" data-setting="coexist"><span></span></button>
    </div>
    <div class="gi-settings-hr"></div>
    <div class="gi-settings-row col">
      <div><strong>\u4E0A\u4E0B\u6587\u9884\u8B66\u7EBF</strong><span>\u8FBE\u5230\u9608\u503C\u540E\u6E29\u548C\u63D0\u9192\u7626\u8EAB\u6216\u6536\u53E3</span></div>
      <div class="gi-seg-mini" data-thresh-group>
        <button type="button" data-thresh="100000">100K</button>
        <button type="button" data-thresh="150000" class="is-active">150K</button>
        <button type="button" data-thresh="200000">200K</button>
      </div>
    </div>
    <div class="gi-settings-hr"></div>
    <div class="gi-settings-row">
      <div><strong>\u7F13\u5B58 TTL \u4E8B\u524D\u5012\u8BA1\u65F6</strong><span>\u4E0A\u4E0B\u6587\u8F83\u5927\u4E14\u4E34\u8FD1\u8FC7\u671F\u65F6\u6E29\u548C\u63D0\u9192</span></div>
      <button class="gi-switch is-on" type="button" role="switch" aria-checked="true" data-setting="ttl"><span></span></button>
    </div>
    <div class="gi-settings-row">
      <div><strong>\u5916\u89C2\u4E3B\u9898</strong><span>\u6DF1\u8272 / \u6D45\u8272\u624B\u52A8\u5207\u6362</span></div>
      <button class="gi-switch is-on" type="button" role="switch" aria-checked="true" data-setting="theme"><span></span></button>
    </div>`}function ln(){return{conversationId:"",hasData:!1,tokens:0,windowLimit:1e6,usedPct:0,warnLine:15e4,reservePct:5,cacheHit:null,cacheDrop:!1,latestColdStart:!1,ttlRisk:!1,ttlLeftSec:0,idleSec:null,segments:[],turns:[],turnSource:"none",compactAt:null,compactionCount:0,settings:{}}}function cn(){return{brainTokens:null,brainTurns:null,localTokens:0,localTurns:0,localCost:null,offloadPct:null,savedTokens:null,savedNote:""}}function Xt(){return{lifecycle:"idle",pulseText:"\u25CB GeminIron \u8FDE\u63A5\u4E2D\u2026",pulseTip:"",granularity:"balanced",projectName:"",progress:"",capabilities:{claude:!0,codex:!0,agentapi:!0},nodes:[],edges:[],hotspot:null,context:ln(),ledger:cn(),usage:{fiveHour:{tokens:0,cost:null},sinceReset:{tokens:0,cost:null}},degraded:!0}}var Le=`/* ============================================================
   GeminIron Cockpit \xB7 shared styles for the drawer and embedded modes.
   Host Antigravity theme tokens come from public CSS custom properties
   (\`--color-background-*\`, \`--color-text-*\`, \u2026) with obsidian/light fallbacks.
   Nothing here prefixes a global selector, so it is Shadow-DOM safe and
   inlined verbatim into \`dist/ui/cockpit-widget.js\`.
   ============================================================ */

.gi-cockpit {
  --gi-canvas: var(--color-background-primary, #0c0c0f);
  --gi-pill: var(--color-background-secondary, #141417);
  --gi-pill-hover: var(--color-background-tertiary, #1a1a1f);
  --gi-surface-raised: var(--color-background-secondary, #121215);
  --gi-surface-overlay: var(--color-background-elevated, #0d0d10);
  --gi-surface-control: var(--color-background-tertiary, #17171b);
  --gi-border: var(--color-border-primary, rgba(255, 255, 255, 0.08));
  --gi-border-strong: var(--color-border-secondary, rgba(255, 255, 255, 0.16));
  --gi-dot: color-mix(in srgb, var(--color-text-primary, #ffffff) 5%, transparent);
  --gi-ink: var(--color-text-primary, #ededf0);
  --gi-ink-soft: var(--color-text-secondary, #a3a3ad);
  --gi-ink-faint: var(--color-text-tertiary, #6b6b76);
  --gi-line: var(--color-border-secondary, rgba(255, 255, 255, 0.07));
  --gi-reserve: color-mix(in srgb, var(--color-text-primary, #ffffff) 11%, transparent);
  --gi-accent: #7c6bff;
  --gi-amber: #f59e0b;
  --gi-crimson: #ef4444;
  --gi-emerald: #10a37f;
  --gi-terracotta: #d97757;
  --gi-sky: #38bdf8;
  --gi-g1: #2979ff;
  --gi-g2: #ff3b30;
  --gi-g3: #ffd400;
  --gi-g4: #1ed760;
  --gi-mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  --gi-font: ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Noto Sans SC", sans-serif;
  --gi-ease: cubic-bezier(0.22, 0.61, 0.24, 1);
  --gi-shadow-drawer: 0 -18px 46px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--gi-border-strong);
  --gi-shadow-pop: 0 14px 34px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--gi-border-strong);

  color: var(--gi-ink);
  font-family: var(--gi-font);
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}

.gi-cockpit[data-theme="light"],
:root[data-theme="light"] .gi-cockpit:not([data-theme="dark"]) {
  color-scheme: light;
  --gi-canvas: var(--color-background-primary, #ffffff);
  --gi-pill: var(--color-background-secondary, #f3f3f6);
  --gi-pill-hover: var(--color-background-tertiary, #eaeaf0);
  --gi-surface-raised: var(--color-background-secondary, #f7f7fa);
  --gi-surface-overlay: var(--color-background-elevated, #ffffff);
  --gi-surface-control: var(--color-background-tertiary, #eeeef3);
  --gi-border: var(--color-border-primary, rgba(20, 20, 28, 0.1));
  --gi-border-strong: var(--color-border-secondary, rgba(20, 20, 28, 0.18));
  --gi-dot: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 5%, transparent);
  --gi-ink: var(--color-text-primary, #1b1b1f);
  --gi-ink-soft: var(--color-text-secondary, #55555f);
  --gi-ink-faint: var(--color-text-tertiary, #85858f);
  --gi-line: var(--color-border-secondary, rgba(20, 20, 28, 0.08));
  --gi-reserve: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 13%, transparent);
  --gi-shadow-drawer: 0 -14px 36px rgba(15, 15, 25, 0.13), 0 0 0 1px var(--gi-border-strong);
  --gi-shadow-pop: 0 12px 30px rgba(15, 15, 25, 0.16), 0 0 0 1px var(--gi-border-strong);
}

.gi-cockpit .gi-light {
  color-scheme: light;
}

@media (prefers-color-scheme: light) {
  .gi-cockpit:not([data-theme="dark"]):not([data-theme="light"]) {
    --gi-canvas: var(--color-background-primary, #ffffff);
    --gi-pill: var(--color-background-secondary, #f3f3f6);
    --gi-pill-hover: var(--color-background-tertiary, #eaeaf0);
    --gi-surface-raised: var(--color-background-secondary, #f7f7fa);
    --gi-surface-overlay: var(--color-background-elevated, #ffffff);
    --gi-surface-control: var(--color-background-tertiary, #eeeef3);
    --gi-border: var(--color-border-primary, rgba(20, 20, 28, 0.1));
    --gi-border-strong: var(--color-border-secondary, rgba(20, 20, 28, 0.18));
    --gi-dot: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 5%, transparent);
    --gi-ink: var(--color-text-primary, #1b1b1f);
    --gi-ink-soft: var(--color-text-secondary, #55555f);
    --gi-ink-faint: var(--color-text-tertiary, #85858f);
    --gi-line: var(--color-border-secondary, rgba(20, 20, 28, 0.08));
    --gi-reserve: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 13%, transparent);
    --gi-shadow-drawer: 0 -14px 36px rgba(15, 15, 25, 0.13), 0 0 0 1px var(--gi-border-strong);
    --gi-shadow-pop: 0 12px 30px rgba(15, 15, 25, 0.16), 0 0 0 1px var(--gi-border-strong);
  }
}

.gi-cockpit[data-theme="dark"],
:root[data-theme="dark"] .gi-cockpit:not([data-theme="light"]) {
  color-scheme: dark;
  --gi-canvas: var(--color-background-primary, #0c0c0f);
  --gi-pill: var(--color-background-secondary, #141417);
  --gi-pill-hover: var(--color-background-tertiary, #1a1a1f);
  --gi-surface-raised: var(--color-background-secondary, #121215);
  --gi-surface-overlay: var(--color-background-elevated, #0d0d10);
  --gi-surface-control: var(--color-background-tertiary, #17171b);
  --gi-border: var(--color-border-primary, rgba(255, 255, 255, 0.08));
  --gi-border-strong: var(--color-border-secondary, rgba(255, 255, 255, 0.16));
  --gi-dot: color-mix(in srgb, var(--color-text-primary, #ffffff) 5%, transparent);
  --gi-ink: var(--color-text-primary, #ededf0);
  --gi-ink-soft: var(--color-text-secondary, #a3a3ad);
  --gi-ink-faint: var(--color-text-tertiary, #6b6b76);
  --gi-line: var(--color-border-secondary, rgba(255, 255, 255, 0.07));
  --gi-reserve: color-mix(in srgb, var(--color-text-primary, #ffffff) 11%, transparent);
  --gi-shadow-drawer: 0 -18px 46px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--gi-border-strong);
  --gi-shadow-pop: 0 14px 34px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--gi-border-strong);
}

.gi-cockpit *,
.gi-cockpit *::before,
.gi-cockpit *::after {
  box-sizing: border-box;
}

.gi-cockpit [hidden] {
  display: none !important;
}

.gi-cockpit button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: none;
  border: 0;
  padding: 0;
}

.gi-cockpit code,
.gi-cockpit .mono {
  font-family: var(--gi-mono);
  font-variant-numeric: tabular-nums;
}

/* ---------------------------------------------------------- *
 * L1 capsule bar \xB7 fixed 30px
 * ---------------------------------------------------------- */

.gi-dock {
  position: relative;
}

.gi-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 30px;
  user-select: none;
}

.gi-bar.is-embedded {
  height: 34px;
  padding: 0 2px;
}

.gi-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-group:nth-child(2) {
  flex: 1 1 auto;
  min-width: 0;
}

.gi-group.right {
  flex: none;
}

.gi-pill {
  height: 26px;
  min-width: 0;
  padding: 0 9px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: background 140ms var(--gi-ease), border-color 140ms var(--gi-ease), color 140ms var(--gi-ease), opacity 160ms var(--gi-ease);
}

/* The embedded panel sits on a slightly lighter host surface; keep the pill
   outline opaque enough to stay crisp at 1x instead of dissolving into it. */
.gi-cockpit.is-embedded .gi-pill {
  border-color: color-mix(in srgb, var(--gi-ink) 16%, transparent);
  background: color-mix(in srgb, var(--gi-pill) 88%, var(--gi-surface-raised));
}

.gi-pill:hover {
  background: var(--gi-pill-hover);
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-pill.is-open {
  background: var(--gi-surface-control);
  border-color: color-mix(in srgb, var(--gi-accent) 55%, transparent);
  color: var(--gi-ink);
}

.gi-pulse {
  max-width: 320px;
}

.gi-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-pulse.is-done {
  border-color: color-mix(in srgb, var(--gi-emerald) 40%, transparent);
  background: color-mix(in srgb, var(--gi-emerald) 9%, var(--gi-pill));
  color: var(--gi-emerald);
}

.gi-pulse.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 45%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 10%, var(--gi-pill));
  color: var(--gi-amber);
}

.gi-pulse.is-tripped {
  border-color: color-mix(in srgb, var(--gi-crimson) 48%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 9%, var(--gi-pill));
  color: var(--gi-crimson);
}

.gi-pulse.is-idle {
  opacity: 0.64;
}

.gi-pulse.is-idle:hover {
  opacity: 1;
}

.gi-orb-16 {
  display: block;
  width: 16px;
  height: 16px;
  flex: none;
}

.gi-center {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}

.gi-center.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 40%, transparent);
  color: var(--gi-amber);
}

.gi-center.is-bad {
  border-color: color-mix(in srgb, var(--gi-crimson) 40%, transparent);
  color: var(--gi-crimson);
}

.gi-mini-gauge {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  width: 38px;
  height: 6px;
  flex: none;
}

.gi-mini-gauge i {
  display: block;
  width: 3px;
  height: 6px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--gi-ink) 12%, transparent);
  transition: background 180ms var(--gi-ease);
}

.gi-mini-gauge i.on {
  background: var(--gi-emerald);
}

.gi-mini-gauge i.on.warn {
  background: var(--gi-amber);
}

.gi-mini-gauge i.on.bad {
  background: var(--gi-crimson);
}

.gi-sep {
  opacity: 0.4;
}

.gi-narrow-cache {
  display: none;
}

.gi-cache-dot {
  width: 5px;
  height: 5px;
  flex: none;
  border-radius: 50%;
  background: var(--gi-crimson);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--gi-crimson) 22%, transparent);
  cursor: pointer;
}

.gi-ttl-chip {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, var(--gi-amber) 38%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-amber) 10%, transparent);
  color: var(--gi-amber);
  font-size: 10px;
  white-space: nowrap;
  animation: gi-ttl-pulse 3.2s var(--gi-ease) infinite;
}

.gi-ttl-chip.is-dead {
  border-color: color-mix(in srgb, var(--gi-crimson) 42%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 10%, transparent);
  color: var(--gi-crimson);
  animation: none;
}

.gi-quick {
  height: 26px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 550;
  white-space: nowrap;
  flex: none;
}

.gi-quick.is-compact {
  border-color: color-mix(in srgb, var(--gi-amber) 44%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 11%, transparent);
  color: var(--gi-amber);
}

.gi-quick.is-takeover {
  border-color: color-mix(in srgb, var(--gi-crimson) 44%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 10%, transparent);
  color: var(--gi-crimson);
}

.gi-icon-btn {
  width: 26px;
  height: 26px;
  flex: none;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  transition: background 140ms var(--gi-ease), border-color 140ms var(--gi-ease), color 140ms var(--gi-ease);
}

.gi-icon-btn:hover,
.gi-icon-btn.is-open {
  background: var(--gi-pill-hover);
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-cockpit.is-refreshing [data-refresh] {
  animation: gi-spin 0.7s linear;
}

@keyframes gi-spin {
  to {
    transform: rotate(360deg);
  }
}

.gi-gran-wrap {
  position: relative;
}

.gi-gran-short {
  display: none;
}

.gi-gran-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6px);
  z-index: 35;
  width: 224px;
  padding: 4px;
  border-radius: 10px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-pop);
  display: flex;
  flex-direction: column;
  gap: 2px;
  animation: gi-rise 140ms var(--gi-ease);
}

.gi-gran-opt {
  padding: 6px 8px;
  border-radius: 7px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.gi-gran-opt:hover {
  background: var(--gi-pill-hover);
}

.gi-gran-opt.is-selected {
  background: color-mix(in srgb, var(--gi-accent) 14%, transparent);
}

.gi-gran-opt strong {
  font-size: 11.5px;
  font-weight: 550;
  color: var(--gi-ink);
}

.gi-gran-opt span {
  font-size: 10px;
  color: var(--gi-ink-faint);
  line-height: 1.4;
}

/* 1px flowing hairline while running */
.gi-bar.is-flowing::after {
  position: absolute;
  right: 6%;
  bottom: -1px;
  left: 6%;
  height: 1px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--gi-emerald) 65%, transparent), color-mix(in srgb, var(--gi-accent) 45%, transparent), transparent);
  background-repeat: no-repeat;
  background-size: 46% 100%;
  content: "";
  animation: gi-hair-flow 3.6s linear infinite;
  pointer-events: none;
}

/* one-shot V8-1 four-color gleam when a batch reaches \`done\` */
.gi-bar.is-gleam .gi-pulse::before {
  position: absolute;
  inset: -1px;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(115deg, var(--gi-g1), var(--gi-g2), var(--gi-g3), var(--gi-g4), var(--gi-g1));
  background-size: 320% 100%;
  content: "";
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
  animation: gi-gleam 0.45s var(--gi-ease) 1 forwards;
  pointer-events: none;
}

.gi-pulse {
  position: relative;
}

/* ---------------------------------------------------------- *
 * L2 drawer (standalone)
 * ---------------------------------------------------------- */

.gi-drawer {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  max-height: min(420px, 50vh);
  border-radius: 14px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-drawer);
  overflow: hidden;
  transform-origin: bottom center;
  animation: gi-rise 170ms var(--gi-ease);
  color: var(--gi-ink);
}

.gi-drawer-head {
  display: flex;
  align-items: center;
  gap: 3px;
}

.gi-head-left {
  min-width: 0;
  flex: 1;
}

.gi-drawer-title {
  display: block;
  overflow: hidden;
  color: var(--gi-ink-soft);
  font-size: 11.5px;
  font-weight: 550;
  letter-spacing: -0.005em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-drawer-head {
  position: relative;
  flex: none;
  height: 40px;
  padding: 0 12px;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid var(--gi-line);
  background: color-mix(in srgb, var(--gi-pill) 45%, var(--gi-surface-overlay));
}

.gi-head-right {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  color: var(--gi-ink-faint);
  font-size: 10.5px;
}

.gi-scope {
  white-space: nowrap;
}

.gi-close,
.gi-gear {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gi-ink-soft);
  font-size: 15px;
}

.gi-gear {
  font-size: 12px;
}

.gi-close:hover,
.gi-gear:hover,
.gi-gear.is-open {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

/* Drawer mode owns its own internal scroller; the embedded page scrolls as a unit. */
.gi-drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  scrollbar-width: thin;
}

.gi-drawer-foot {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-top: 1px solid var(--gi-line);
  background: color-mix(in srgb, var(--gi-pill) 34%, var(--gi-surface-overlay));
}

.gi-drawer-foot { font-size: 10px; color: var(--gi-ink-faint); }

.gi-drawer-foot > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-drawer-foot .gi-btn {
  flex: none;
  white-space: nowrap;
}

/* ---------------------------------------------------------- *
 * Embedded: the side panel docks the same vertical page inline
 * ---------------------------------------------------------- */

.gi-cockpit.is-embedded {
  display: block;
  border: 0;
}

.gi-embedded-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  overflow: visible;
}

/* The pulse bar is the ONE sticky element: it pins while the page scrolls. */
.gi-cockpit.is-embedded .gi-bar.is-embedded {
  position: sticky;
  top: 0;
  z-index: 20;
  height: 34px;
  padding: 0 2px;
  border-bottom: 1px solid var(--gi-line);
  background: color-mix(in srgb, var(--gi-canvas) 88%, transparent);
  backdrop-filter: blur(10px);
}

.gi-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 8px 0 4px;
}

.gi-page-topo {
  min-width: 0;
}

.gi-page-telemetry {
  display: flex;
  flex-direction: column;
  gap: 0;
  min-width: 0;
}

.gi-page-ledger {
  min-width: 0;
  padding-bottom: 6px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--gi-line);
}

.gi-page-monitor {
  min-width: 0;
}

.gi-page-monitor:empty {
  display: none;
}

.gi-cockpit.is-embedded .gi-inline-foot:empty {
  display: none;
}

.gi-cockpit.is-embedded .gi-inline-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 2px 8px;
  border-top: 1px solid var(--gi-line);
  font-size: 10px;
  color: var(--gi-ink-faint);
}

/* When the host shows the full node list, collapse the page away. */
.gi-cockpit.is-embedded-nodes .gi-page,
.gi-cockpit.is-embedded-nodes .gi-inline-foot {
  display: none;
}

/* Quick settings popover */
.gi-settings {
  position: absolute;
  top: 38px;
  right: 8px;
  z-index: 45;
  width: 260px;
  padding: 10px;
  border-radius: 11px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-pop);
  display: flex;
  flex-direction: column;
  gap: 9px;
  animation: gi-rise 130ms var(--gi-ease);
}

.gi-cockpit.is-embedded .gi-settings {
  position: relative;
  top: auto;
  right: auto;
  width: auto;
  margin: 0 10px 10px;
  box-shadow: 0 0 0 1px var(--gi-border);
}

.gi-settings-title {
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--gi-ink-faint);
}

.gi-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.gi-settings-row.col {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.gi-settings-row strong {
  display: block;
  font-size: 11.5px;
  font-weight: 550;
  color: var(--gi-ink);
}

.gi-settings-row span {
  display: block;
  font-size: 10px;
  color: var(--gi-ink-faint);
  line-height: 1.35;
}

.gi-settings-hr {
  height: 1px;
  background: var(--gi-line);
  margin: 1px 0;
}

.gi-switch {
  position: relative;
  width: 32px;
  height: 18px;
  flex: none;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-surface-control);
  transition: background 160ms var(--gi-ease), border-color 160ms var(--gi-ease);
}

.gi-switch > span {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--gi-ink-faint);
  transition: left 160ms var(--gi-ease), background 160ms var(--gi-ease);
}

.gi-switch.is-on {
  border-color: color-mix(in srgb, var(--gi-accent) 50%, transparent);
  background: color-mix(in srgb, var(--gi-accent) 35%, transparent);
}

.gi-switch.is-on > span {
  left: 16px;
  background: var(--gi-ink);
}

.gi-seg-mini {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border: 1px solid var(--gi-border);
  border-radius: 7px;
  background: var(--gi-pill);
}

.gi-seg-mini button {
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  color: var(--gi-ink-soft);
  font-size: 10px;
  white-space: nowrap;
}

.gi-seg-mini button.is-active {
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  box-shadow: 0 0 0 1px var(--gi-border);
}

/* ---------------------------------------------------------- *
 * Orb topology \xB7 ultra-compact canvas + idle standby strip
 * ---------------------------------------------------------- */

.gi-topo {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-topo-canvas {
  position: relative;
  flex: none;
  height: 148px;
  border: 1px solid var(--gi-line);
  border-radius: 11px;
  background-color: color-mix(in srgb, var(--gi-canvas) 42%, var(--gi-surface-raised));
  background-image: radial-gradient(circle, var(--gi-dot) 0.7px, transparent 1px);
  background-size: 14px 14px;
  overflow: hidden;
  outline: none;
}

.gi-topo-canvas.is-idle {
  height: 140px;
}

/* Standby strip: one line (~40px) replacing the canvas while the session idles. */
.gi-topo-standby {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 4px 8px;
  border: 1px solid var(--gi-line);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gi-canvas) 40%, var(--gi-surface-raised));
}

.gi-standby-orb-wrap {
  display: inline-flex;
  flex: none;
  width: 28px;
  height: 28px;
}

.gi-standby-orb {
  display: block;
  width: 28px;
  height: 28px;
}

.gi-standby-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  gap: 1px;
}

.gi-standby-title {
  color: var(--gi-ink);
  font-size: 11px;
  font-weight: 550;
  white-space: nowrap;
}

.gi-standby-sub {
  overflow: hidden;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-standby-toggle {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--gi-ink-faint);
  font-size: 12px;
  line-height: 1;
  transition: background 130ms var(--gi-ease), color 130ms var(--gi-ease);
}

.gi-standby-toggle:hover {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

.gi-cockpit.is-embedded .gi-topo-standby {
  min-height: 42px;
  padding: 3px 9px;
}

/* Expanded idle canvas (user peeked): keep the standby strip above it. */
.gi-topo.is-standby.is-standby-collapsed .gi-topo-canvas {
  display: none;
}

.gi-topo-canvas:focus-visible {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 55%, transparent);
}

/* Ultra-compact active canvas in the unified side panel (~96px pure-orb row). */
.gi-cockpit.is-embedded .gi-topo-canvas {
  height: 96px;
  border-radius: 10px;
}

.gi-cockpit.is-embedded .gi-topo-canvas.is-idle {
  height: 96px;
}

.gi-cockpit.is-embedded .gi-orb-node {
  gap: 0;
  padding: 5px;
}

/* Embedded bar stays sleek: keep pulse visible even on 420px sidebars. */
.gi-cockpit.is-embedded .gi-bar > .gi-group:first-child {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
}

.gi-topo-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.gi-edge {
  fill: none;
  stroke-width: 1.25;
  stroke-linecap: round;
}

.gi-edge.is-run {
  stroke: color-mix(in srgb, var(--gi-accent) 62%, transparent);
}

.gi-edge.is-verify {
  stroke: color-mix(in srgb, var(--gi-accent) 52%, transparent);
}

.gi-edge.is-queued {
  stroke: color-mix(in srgb, var(--gi-ink) 22%, transparent);
  stroke-dasharray: 3 5;
}

.gi-edge.is-pass {
  stroke: color-mix(in srgb, var(--gi-emerald) 48%, transparent);
}

.gi-edge.is-warn {
  stroke: color-mix(in srgb, var(--gi-amber) 48%, transparent);
}

.gi-edge.is-fail {
  stroke: color-mix(in srgb, var(--gi-crimson) 52%, transparent);
}

.gi-edge-flow {
  fill: none;
  stroke: var(--gi-ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-dasharray: 2.5 97.5;
  animation: gi-edge-travel 1.7s linear infinite;
}

.gi-orb-node {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 5px 4px;
  border-radius: 10px;
  outline: none;
  transform: translate(-50%, -50%);
  transition: background 140ms var(--gi-ease), box-shadow 140ms var(--gi-ease);
}

.gi-orb-node:hover {
  background: color-mix(in srgb, var(--gi-ink) 4%, transparent);
}

.gi-orb-node:focus-visible {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 60%, transparent);
}

.gi-orb-node.is-selected {
  background: color-mix(in srgb, var(--gi-accent) 8%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 42%, transparent);
}

.gi-orb-node.is-icon-only {
  gap: 0;
  padding: 5px;
  border-radius: 999px;
}

.gi-orb-dot {
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  border: 1.5px solid var(--gi-canvas);
  background: var(--gi-ink-faint);
}

.gi-orb-dot.is-run { background: var(--gi-sky); }
.gi-orb-dot.is-pass { background: var(--gi-emerald); }
.gi-orb-dot.is-warn { background: var(--gi-amber); }
.gi-orb-dot.is-fail { background: var(--gi-crimson); }
.gi-orb-dot.is-verify { background: var(--gi-accent); }

.gi-orb-hover-tip {
  position: absolute;
  z-index: 40;
  min-width: 156px;
  max-width: 240px;
  padding: 7px 9px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 9px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-pop);
  transform: translate(-50%, -100%);
  pointer-events: none;
  animation: gi-rise 110ms var(--gi-ease);
}

.gi-orb-hover-tip.is-below {
  transform: translate(-50%, 0);
}

.gi-orb-tip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gi-orb-tip-head strong {
  min-width: 0;
  overflow: hidden;
  color: var(--gi-ink);
  font-size: 11px;
  font-weight: 560;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-orb-tip-sub {
  margin-top: 3px;
  color: var(--gi-ink-soft);
  font-size: 10px;
  line-height: 1.38;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.gi-orb-tip-hint {
  margin-top: 3px;
  color: var(--gi-ink-faint);
  font-size: 9px;
}

.gi-orb-node .orb,
.gi-orb-node .orb-canvas {
  display: block;
  width: var(--orb-size, 32px);
  height: var(--orb-size, 32px);
}

/* The L1 pulse orb is 16px regardless of the node-orb defaults. */
.gi-orb-16.orb,
canvas.gi-orb-16 {
  width: 16px;
  height: 16px;
}

.gi-orb-name {
  color: var(--gi-ink);
  font-size: 10.5px;
  font-weight: 550;
  line-height: 1.2;
  white-space: nowrap;
}

.gi-orb-node.is-quiet .gi-orb-name {
  color: var(--gi-ink-soft);
  font-weight: 500;
}

.gi-orb-cap {
  font-size: 9px;
  line-height: 1.2;
  white-space: nowrap;
  color: var(--gi-ink-faint);
}

.gi-orb-cap.is-run { color: var(--gi-sky); }
.gi-orb-cap.is-pass { color: var(--gi-emerald); }
.gi-orb-cap.is-warn { color: var(--gi-amber); }
.gi-orb-cap.is-fail { color: var(--gi-crimson); }
.gi-orb-cap.is-verify { color: var(--gi-accent); }

.gi-cockpit.is-embedded .gi-orb-cap {
  display: none;
}

.gi-cockpit.is-embedded .gi-orb-name {
  max-width: 84px;
  overflow: hidden;
  font-size: 9.5px;
  font-weight: 500;
  text-overflow: ellipsis;
}

.gi-cockpit.is-embedded .gi-orb-node {
  border-radius: 8px;
}

.gi-topo-canvas.is-narrow .gi-orb-cap {
  display: none;
}

.gi-pill.is-run { color: var(--gi-sky); border-color: color-mix(in srgb, var(--gi-sky) 34%, transparent); background: color-mix(in srgb, var(--gi-sky) 8%, transparent); }
.gi-pill.is-pass { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 34%, transparent); background: color-mix(in srgb, var(--gi-emerald) 8%, transparent); }
.gi-pill.is-warn { color: var(--gi-amber); border-color: color-mix(in srgb, var(--gi-amber) 36%, transparent); background: color-mix(in srgb, var(--gi-amber) 8%, transparent); }
.gi-pill.is-fail { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 38%, transparent); background: color-mix(in srgb, var(--gi-crimson) 8%, transparent); }
.gi-pill.is-verify { color: var(--gi-accent); border-color: color-mix(in srgb, var(--gi-accent) 36%, transparent); background: color-mix(in srgb, var(--gi-accent) 9%, transparent); }

.gi-topo-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  color: var(--gi-ink-faint);
}

.gi-drawer-foot.gi-topo-footer,
.gi-inline-foot.gi-topo-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  color: var(--gi-ink-faint);
}

/* node card \u2014 one compact inspector directly under the canvas */
.gi-cockpit.is-embedded .gi-topo-card {
  gap: 5px;
  padding: 7px 9px 8px;
  border-radius: 9px;
}

.gi-topo-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 10px 9px;
  border: 1px solid var(--gi-border);
  border-radius: 10px;
  background: var(--gi-surface-raised);
  animation: gi-rise 130ms var(--gi-ease);
}

.gi-node-card-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-node-card-title {
  min-width: 0;
  overflow: hidden;
  color: var(--gi-ink);
  font-size: 11.5px;
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-node-card-sub {
  color: var(--gi-ink-faint);
  font-size: 9.5px;
  white-space: nowrap;
}

.gi-node-card-close {
  width: 20px;
  height: 20px;
  margin-left: auto;
  flex: none;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gi-ink-faint);
  font-size: 13px;
}

.gi-node-card-close:hover {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

.gi-node-gate-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.gi-node-note {
  color: var(--gi-ink-soft);
  font-size: 10px;
  line-height: 1.45;
}

.gi-node-note.is-pass { color: var(--gi-emerald); }
.gi-node-note.is-warn { color: var(--gi-amber); }
.gi-node-note.is-fail { color: var(--gi-crimson); }

.gi-node-files {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.gi-node-files:empty {
  display: none;
}

.gi-node-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.gi-node-hint {
  margin-left: auto;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
  white-space: nowrap;
}

.gi-gate-pill {
  height: 19px;
  flex: none;
  padding: 0 7px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: 10px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.gi-gate-pill.is-pass { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 35%, transparent); background: color-mix(in srgb, var(--gi-emerald) 9%, transparent); }
.gi-gate-pill.is-fail { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 38%, transparent); background: color-mix(in srgb, var(--gi-crimson) 9%, transparent); }
.gi-gate-pill.is-warn { color: var(--gi-amber); border-color: color-mix(in srgb, var(--gi-amber) 38%, transparent); background: color-mix(in srgb, var(--gi-amber) 9%, transparent); }
.gi-gate-pill.is-pending,
.gi-gate-pill.is-missing { color: var(--gi-ink-faint); }

.gi-cockpit.is-embedded .gi-gate-pill,
.gi-cockpit.is-embedded .gi-review,
.gi-cockpit.is-embedded .gi-file-chip {
  border-color: color-mix(in srgb, var(--gi-ink) 14%, transparent);
}

.gi-review {
  height: 19px;
  padding: 0 7px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  color: var(--gi-ink-faint);
  font-size: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-review.is-approved { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 34%, transparent); background: color-mix(in srgb, var(--gi-emerald) 8%, transparent); }
.gi-review.is-rejected { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 36%, transparent); background: color-mix(in srgb, var(--gi-crimson) 8%, transparent); }

.gi-file-chip {
  height: 21px;
  max-width: 250px;
  padding: 0 6px;
  border: 1px solid var(--gi-border);
  border-radius: 6px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-family: var(--gi-mono);
  font-size: 10px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: border-color 130ms var(--gi-ease), color 130ms var(--gi-ease);
}

.gi-file-chip:hover {
  border-color: color-mix(in srgb, var(--gi-accent) 55%, transparent);
  color: var(--gi-ink);
}

.gi-file-chip.is-outside {
  border-color: color-mix(in srgb, var(--gi-amber) 48%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 8%, transparent);
  color: var(--gi-amber);
}

.gi-fpath {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-add { color: var(--gi-emerald); }
.gi-del { color: var(--gi-crimson); }

.gi-track-tag {
  height: 16px;
  padding: 0 5px;
  flex: none;
  border-radius: 4px;
  font-size: 9px;
  letter-spacing: 0.04em;
  display: inline-flex;
  align-items: center;
}

.gi-track-tag.is-zero {
  border: 1px solid color-mix(in srgb, var(--gi-emerald) 28%, transparent);
  background: color-mix(in srgb, var(--gi-emerald) 9%, transparent);
  color: var(--gi-emerald);
}

.gi-track-tag.is-brain {
  border: 1px solid color-mix(in srgb, var(--gi-accent) 30%, transparent);
  background: color-mix(in srgb, var(--gi-accent) 10%, transparent);
  color: var(--gi-accent);
}

.gi-btn {
  height: 23px;
  padding: 0 8px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 6px;
  background: var(--gi-surface-control);
  color: var(--gi-ink);
  font-size: 10.5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  transition: background 130ms var(--gi-ease), border-color 130ms var(--gi-ease);
}

.gi-btn:hover {
  background: var(--gi-pill-hover);
}

.gi-btn.is-armed {
  border-color: color-mix(in srgb, var(--gi-crimson) 60%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 16%, transparent);
  color: var(--gi-crimson);
}

.gi-btn.quiet {
  border-color: transparent;
  background: transparent;
  color: var(--gi-ink-soft);
}

.gi-btn.quiet:hover {
  background: var(--gi-pill);
  color: var(--gi-ink);
}

.gi-log-tail {
  margin: 0;
  max-height: 132px;
  padding: 7px 9px;
  border: 1px solid var(--gi-line);
  border-radius: 7px;
  background: var(--gi-canvas);
  color: var(--gi-ink-soft);
  font-family: var(--gi-mono);
  font-size: 10px;
  line-height: 1.55;
  overflow: auto;
  white-space: pre-wrap;
}

/* ---------------------------------------------------------- *
 * Context & savings ledger (always visible, above the telemetry body)
 * ---------------------------------------------------------- */

.gi-ledger {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-ctx-meter,
.gi-spark,
.gi-ledger-card {
  border: 1px solid var(--gi-line);
  border-radius: 10px;
  background: var(--gi-surface-raised);
}

.gi-ctx-meter {
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-ctx-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: 11px;
}

.gi-ctx-head strong {
  color: var(--gi-ink);
  font-size: 11.5px;
  font-weight: 550;
}

.gi-ctx-stack {
  height: 10px;
  display: flex;
  gap: 1px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-ink) 7%, transparent);
}

.gi-ctx-seg {
  height: 100%;
  min-width: 2px;
  cursor: help;
  transition: filter 140ms var(--gi-ease);
}

.gi-ctx-seg:hover {
  filter: brightness(1.35);
}

.gi-ctx-seg.is-reserve,
.gi-ctx-legend .is-reserve {
  background: repeating-linear-gradient(135deg, var(--gi-reserve) 0 3px, transparent 3px 6px);
}

.gi-ctx-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 10px;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
}

.gi-ctx-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-ctx-legend i {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 2px;
}

.gi-ctx-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: 10px;
}

.gi-ctx-sub .warn { color: var(--gi-amber); }
.gi-ctx-sub .bad { color: var(--gi-crimson); }

.gi-ttl-live {
  color: var(--gi-amber);
  font-family: var(--gi-mono);
}

.gi-ttl-live.is-dead {
  color: var(--gi-crimson);
}

.gi-spark {
  padding: 8px 11px 9px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-spark-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: 10px;
}

.gi-spark-head strong {
  color: var(--gi-ink);
  font-size: 11px;
  font-weight: 550;
}

.gi-spark-wrap {
  position: relative;
  height: 32px;
}

.gi-spark-bars {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-end;
  gap: 3px;
}

.gi-spark-bar {
  flex: 1;
  min-width: 0;
  border-radius: 2px 2px 0 0;
  cursor: help;
  transition: filter 130ms var(--gi-ease);
}

.gi-spark-bar:hover {
  filter: brightness(1.3);
}

.gi-spark-bar.is-hi { background: color-mix(in srgb, var(--gi-emerald) 78%, transparent); }
.gi-spark-bar.is-mid { background: color-mix(in srgb, var(--gi-amber) 72%, transparent); }
.gi-spark-bar.is-bad { background: color-mix(in srgb, var(--gi-crimson) 82%, transparent); }

.gi-spark-divider {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 0;
  border-left: 1px dashed color-mix(in srgb, var(--gi-ink) 28%, transparent);
  pointer-events: none;
}

.gi-spark-divider::after {
  position: absolute;
  top: -9px;
  left: 3px;
  color: var(--gi-ink-faint);
  content: "/compact";
  font-size: 8px;
  white-space: nowrap;
}

.gi-spark-legend {
  display: flex;
  gap: 10px;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
}

.gi-spark-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-spark-legend i {
  width: 6px;
  height: 6px;
  border-radius: 1px;
}

.gi-spark-legend i.is-divider {
  width: 0;
  height: 0;
}

.gi-spark-empty {
  padding: 6px 0;
  color: var(--gi-ink-faint);
  font-size: 10px;
}

.gi-savings {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.gi-ledger-card {
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gi-ledger-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: var(--gi-ink-faint);
  font-size: 9.5px;
}

.gi-ledger-value {
  color: var(--gi-ink);
  font-family: var(--gi-mono);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.gi-ledger-sub {
  color: var(--gi-ink-soft);
  font-size: 9.5px;
  line-height: 1.35;
}

.gi-callout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--gi-emerald) 30%, transparent);
  border-radius: 9px;
  background: color-mix(in srgb, var(--gi-emerald) 7%, transparent);
  font-size: 11px;
  line-height: 1.45;
}

.gi-callout.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 38%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 8%, transparent);
}

.gi-callout-actions {
  display: flex;
  flex: none;
  gap: 5px;
}

.gi-usage-foot {
  display: flex;
  align-items: center;
  gap: 8px;
}

.gi-usage-num {
  color: var(--gi-ink-soft);
  font-size: 10px;
  white-space: nowrap;
}

.gi-link {
  margin-left: auto;
  color: var(--gi-ink-soft);
  font-size: 10px;
  white-space: nowrap;
}

.gi-link:hover {
  color: var(--gi-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.gi-tip {
  position: fixed;
  z-index: 9999;
  max-width: 300px;
  padding: 5px 8px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 7px;
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  font-size: 10.5px;
  line-height: 1.4;
  box-shadow: var(--gi-shadow-pop);
  pointer-events: none;
  animation: gi-rise 110ms var(--gi-ease);
}

.gi-toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 90;
  max-width: 420px;
  padding: 8px 12px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 9px;
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  font-size: 11.5px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);
  animation: gi-rise 150ms var(--gi-ease);
}

.gi-cockpit.is-embedded .gi-toast {
  position: sticky;
  right: auto;
  bottom: 0;
  margin: 0 10px 8px;
}

/* ---------------------------------------------------------- *
 * Narrow (<560px)
 * ---------------------------------------------------------- */

.gi-cockpit.is-narrow .gi-gran-short { display: inline; }
.gi-cockpit.is-narrow [data-gran-full] { display: none; }
.gi-cockpit.is-narrow .gi-mini-gauge { display: none; }
.gi-cockpit.is-narrow .gi-wide { display: none; }
.gi-cockpit.is-narrow .gi-narrow-cache { display: inline; }
.gi-cockpit:not(.is-embedded).is-narrow .gi-bar > .gi-group:first-child { display: none; }
.gi-cockpit.is-narrow .gi-center { max-width: none; }
.gi-cockpit.is-narrow .gi-orb-cap { display: none; }
.gi-cockpit.is-narrow .gi-scope { display: none; }
.gi-cockpit.is-narrow .gi-spark-legend { flex-wrap: wrap; gap: 4px 10px; }

@media (max-width: 560px) {
  .gi-cockpit .gi-gran-short { display: inline; }
  .gi-cockpit [data-gran-full] { display: none; }
  .gi-cockpit .gi-mini-gauge { display: none; }
  .gi-cockpit .gi-wide { display: none; }
  .gi-cockpit .gi-narrow-cache { display: inline; }
  .gi-cockpit:not(.is-embedded) .gi-bar > .gi-group:first-child { display: none; }
  .gi-cockpit .gi-center { max-width: none; }
  .gi-cockpit .gi-orb-cap { display: none; }
  .gi-cockpit .gi-scope { display: none; }
}

/* ---------------------------------------------------------- *
 * Keyframes
 * ---------------------------------------------------------- */

@keyframes gi-rise {
  from { opacity: 0; transform: translateY(8px) scale(0.992); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes gi-edge-travel {
  from { stroke-dashoffset: 100; }
  to { stroke-dashoffset: 0; }
}

@keyframes gi-hair-flow {
  from { background-position: -60% 0; }
  to { background-position: 160% 0; }
}

@keyframes gi-gleam {
  0% { background-position: 100% 0; opacity: 1; }
  75% { opacity: 0.85; }
  100% { background-position: 0 0; opacity: 0; }
}

@keyframes gi-ttl-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.68; }
}

@media (prefers-reduced-motion: reduce) {
  .gi-cockpit *,
  .gi-cockpit *::before,
  .gi-cockpit *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}

/* Idle state: a single serene brain orb centered in the canvas. */
.gi-topo-idle {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.gi-orb-node.is-static {
  position: static;
  transform: none;
  pointer-events: auto;
}

/* Coexist mode: smoothly collapse the duplicate center fuel gauge. */
.gi-bar.is-coexist .gi-center {
  width: 0;
  max-width: 0;
  gap: 0;
  padding-right: 0;
  padding-left: 0;
  border-width: 0;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
}
`;var pn=2500,ft=class{constructor(t,e,i){this.baseUrl=t;this.token=e;this.projectRoot=i}baseUrl;token;projectRoot;async request(t,e={}){let i={Accept:"application/json"};this.token&&(i.Authorization=`Bearer ${this.token}`),e.body&&(i["Content-Type"]="application/json");try{let r=await fetch(`${this.baseUrl.replace(/\/$/,"")}${t}`,{...e,headers:i});return r.ok?await r.json():null}catch{return null}}async fetchState(){let t=new URLSearchParams;this.projectRoot&&t.set("project_root",this.projectRoot),t.set("window","5h");let e=await this.request(`/api/state?${t.toString()}`);return e?Ut(e):null}async setGranularity(t){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"set_granularity",granularity:t})})}async cancelJob(t){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"cancel",job_id:t})})}async getJobDetails(t){let e=await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"get_details",job_id:t,log_tail_lines:12})});if(!e)return null;let i=e.result;if(!i||typeof i!="object"||Array.isArray(i))return null;let r=i,o=r.git&&typeof r.git=="object"?r.git:{},s=o.changed_files??o.changedFiles??r.changed_files,a=Array.isArray(s)?s.map(d=>typeof d=="string"?d:"").filter(Boolean):void 0;return{summary:typeof r.last_message=="string"?r.last_message:typeof r.summary=="string"?r.summary:void 0,stdout_tail:typeof r.stdout_tail=="string"?r.stdout_tail:void 0,stderr_tail:typeof r.stderr_tail=="string"?r.stderr_tail:void 0,changed_files:a}}async updateMonitorSettings(t){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"update_monitor_settings",settings:t})})}async refresh(){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"refresh"})})}};function He(n,t,e={}){return{fetchState:()=>t.fetchState(),setGranularity:i=>t.setGranularity(i),cancelJob:i=>t.cancelJob(i),getJobDetails:i=>t.getJobDetails(i),updateMonitorSettings:i=>t.updateMonitorSettings(i),openFileDiff:t.openFileDiff?i=>t.openFileDiff(i):void 0,prefillOrSendPrompt:async i=>{if(e.onPrefill?.(i),t.prefillOrSendPrompt){await t.prefillOrSendPrompt(i);return}n.dispatchEvent(new CustomEvent("geminiron-prefill",{detail:{text:i},bubbles:!0,composed:!0}))},openFullPanel:i=>{e.onOpenPanel?.(i),t.openFullPanel?.(i)}}}var mt=class extends HTMLElement{static observedAttributes=["api-url","api-token","project-root","theme","coexist","poll-ms"];controller=null;adapter=null;root=null;stylesInjected=!1;connectedCallback(){if(!this.root){let t=this.attachShadow({mode:"open"});if(!this.stylesInjected){let i=document.createElement("style");i.textContent=Le,t.appendChild(i),this.stylesInjected=!0}let e=document.createElement("div");e.className="gi-cockpit is-drawer",e.setAttribute("data-theme",this.getAttribute("theme")??"auto"),t.appendChild(e),this.root=e}this.applyTheme(),this.adapter||(this.adapter=this.buildHttpAdapter()),this.mount()}disconnectedCallback(){this.controller?.dispose(),this.controller=null}attributeChangedCallback(t){t==="theme"&&this.applyTheme(),t==="poll-ms"&&this.isConnected&&(this.controller?.dispose(),this.controller=null,this.mount())}setAdapter(t){this.adapter=t,this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}refresh(){this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}applyTheme(){if(!this.root)return;let t=this.getAttribute("theme")??"auto";this.root.setAttribute("data-theme",t),this.style.colorScheme=t==="auto"?"light dark":t}buildHttpAdapter(){let t=this.getAttribute("api-url");if(!t)return{fetchState:async()=>null,setGranularity:async()=>{},cancelJob:async()=>{},getJobDetails:async()=>null,updateMonitorSettings:async()=>{}};let e=new ft(t,this.getAttribute("api-token")??"",this.getAttribute("project-root")??"");return He(this,e)}mount(){if(!this.root||!this.adapter)return;let t=Number(this.getAttribute("poll-ms"))||pn;this.controller=new Ct(this.root,{mode:"drawer",adapter:this.adapter,pollMs:t,notify:e=>this.controller?.showToast(e)})}},_e=!1;function Qt(){typeof customElements>"u"||_e||(_e=!0,customElements.get("geminiron-cockpit")||customElements.define("geminiron-cockpit",mt))}var gn={element:"geminiron-cockpit",GeminIronCockpitElement:mt,HttpCockpitAdapter:ft,register:Qt,normalizeCockpitState:Ut};typeof window<"u"&&(window.GeminIronCockpit=gn,Qt());return Ne(un);})();

