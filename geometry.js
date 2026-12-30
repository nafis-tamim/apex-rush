import * as T from './three.js';
import {randomStream} from './track.js';

export const v3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const group=(parent,x=0,y=0,z=0)=>{
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
};
export const standard=(color,roughness=.5,metalness=.08,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra});
export const basic=(color,light=1,extra={})=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(light),...extra});
export function texture(width,height,paint,linear=false){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  paint(canvas.getContext('2d'),width,height,randomStream(width+height));
  const t=new T.CanvasTexture(canvas);
  t.colorSpace=linear?T.NoColorSpace:T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
  return t;
}
export const cube=new T.BoxGeometry(),quad=new T.PlaneGeometry(),
  cylinder=new T.CylinderGeometry(1,1,1,12),ball=new T.SphereGeometry(1,20,14);
export function part(parent,shape,mat,x,y,z,w=1,h=1,l=1,rx=0,ry=0,rz=0){
  const obj=new T.Mesh(shape,mat);
  obj.position.set(x,y,z);obj.scale.set(w,h,l);obj.rotation.set(rx,ry,rz,'YXZ');
  parent.add(obj);return obj;
}
export const box=(parent,mat,...args)=>part(parent,cube,mat,...args);
export const panel=(parent,mat,x,y,z,w,h,rx=0,ry=0,rz=0)=>part(parent,quad,mat,x,y,z,w,h,1,rx,ry,rz);
export function beam(parent,mat,start,end,r1,r2=r1){
  const a=v3(...start),b=v3(...end),center=a.clone().lerp(b,.5);
  const shaft=part(parent,cylinder,mat,...center.toArray(),r1,a.distanceTo(b),r2);
  shaft.quaternion.setFromUnitVectors(v3(0,1,0),b.sub(a).normalize());return shaft;
}
export function tube(parent,mat,points,r,steps=28){
  const path=new T.CatmullRomCurve3(points.map(p=>v3(...p)));
  return part(parent,new T.TubeGeometry(path,steps,r,10,false),mat,0,0,0);
}
export function surface(positions,uvs,indices){
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geom.setIndex(indices);
  geom.computeVertexNormals();return geom;
}
// Cross sections [longitudinal position, height, half width, half height].
export function shell(parent,mat,rings,roundness=.65,sides=20){
  const pos=[],uv=[],indices=[];
  const power=x=>Math.sign(x)*Math.pow(Math.abs(x),roundness);
  for(let i=0;i<rings.length;i++){
    const [z,y,w,h]=rings[i];
    for(let j=0;j<=sides;j++){
      let a=j*2*Math.PI/sides;
      pos.push(w*power(Math.cos(a)),y+h*power(Math.sin(a)),z);
      uv.push(j/sides,i/(rings.length-1));
      if(i&&j){let d=i*(sides+1)+j,b=d-sides-1;indices.push(b-1,b,d,b-1,d,d-1)}
    }
  }
  mat.side=T.DoubleSide;
  return part(parent,surface(pos,uv,indices),mat,0,0,0);
}
// Collapse rigid children to material/shape batches. Dynamic groups stay separate.
export function instance(root){
  const groups=new Map();
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  root.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh)return;
    const key=o.geometry.uuid+o.material.uuid;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(o);
  });
  for(const list of groups.values()){
    if(list.length<2)continue;
    let a=list[0],mesh=new T.InstancedMesh(a.geometry,a.material,list.length);
    list.forEach((o,i)=>{
      mesh.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
      o.removeFromParent();
    });
    mesh.computeBoundingSphere();root.add(mesh);
  }
  // Remove empty construction groups. Keep moving ancestors intact.
  const trim=g=>{
    for(const o of g.children.slice())if(o.isGroup){trim(o);if(!o.children.length)g.remove(o)}
  };
  trim(root);
  return root;
}
export function stencil(text,fg,bg='#0b101b',w=1024,h=128){
  return texture(w,h,(c,W,H)=>{
    c.fillStyle=bg;c.fillRect(0,0,W,H);c.fillStyle=fg;
    c.font='italic 900 '+Math.floor(H*.81)+'px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText(text,W*.5,H*.56,W*.92);
  });
}
export function shadowTexture(){
  return texture(128,128,(c,w,h)=>{
    const gradient=c.createRadialGradient(64,64,8,64,64,64);
    gradient.addColorStop(0,'#000');gradient.addColorStop(.57,'rgba(0,0,0,.85)');gradient.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=gradient;c.fillRect(0,0,w,h);
  });
}
