"""Generate an original concept AMR mechanical assembly with CadQuery 2.7.
Units mm. Geometry is intentionally schematic, not manufacturing release.
python engineering/cad/generate.py --out web/assets
python engineering/cad/generate.py --config design.json --out variants/my-design
"""
import argparse, csv, json, math
from pathlib import Path
import cadquery as cq

DEFAULT = {"width_mm":720,"length_mm":920,"wheel_radius_mm":120,"payload_kg":32}
def box(w,l,h,x=0,y=0,z=0):
    return cq.Workplane("XY").box(w,l,h).translate((x,y,z))
def cyl(r,h,x,y,z,axis="z"):
    a=cq.Workplane("XY").cylinder(h,r)
    if axis=="x": a=a.rotate((0,0,0),(0,1,0),90)
    elif axis=="y": a=a.rotate((0,0,0),(1,0,0),90)
    return a.translate((x,y,z))
def generate(config,out):
    w,l,r=(float(config[k]) for k in ("width_mm","length_mm","wheel_radius_mm"))
    if not(600<=w<=880 and 740<=l<=1080 and 90<=r<=150): raise ValueError("Geometry outside supported design range.")
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    assembly=cq.Assembly(name="IW-AMR-01",color=cq.Color(.30,.43,.47))
    parts=[]
    def part(name,shape,color,material,qty=1):
        s=shape.val()
        if not s.isValid() or s.Volume()<=0:raise ValueError(f"Invalid geometry: {name}")
        assembly.add(s,name=name,color=cq.Color(*color));parts.append((name,s,material,qty))
    # structural tray cutouts preserve drive clearance, fastener bores and cable slots
    chassis=box(w,l,12,z=105)
    for x in (-w/2+50,w/2-50):
        for y in (-l/2+65,l/2-65):
            chassis=chassis.cut(cyl(6,40,x,y,105))
    for x in (-w/2+55,w/2-55):
        chassis=chassis.cut(box(108,285,30,x,0,105))
    chassis=chassis.cut(box(120,85,30,0,-l*.23,105))
    part("base_plate",chassis,(.35,.48,.56),"6061-T6 aluminum concept")
    for side in (-1,1):
        hand="L" if side<0 else "R"
        part(f"longitudinal_rail_{hand}",box(35,l-64,58,side*(w/2-34),0,140),(.30,.41,.48),"Aluminum extrusion")
        part(f"drive_motor_{hand}",cyl(58,135,side*(w/2-165),0,r+10,"x"),(.24,.48,.49),"48 V BLDC (placeholder)")
        part(f"gearbox_{hand}",cyl(44,60,side*(w/2-72),0,r,"x"),(.65,.53,.30),"12:1 gearbox (placeholder)")
        tire=cyl(r,80,side*(w/2+12),0,r,"x").cut(cyl(r*.6,90,side*(w/2+12),0,r,"x"))
        part(f"drive_tire_{hand}",tire,(.09,.12,.14),"Polyurethane")
        hub=cyl(r*.59,82,side*(w/2+12),0,r,"x").cut(cyl(16,100,side*(w/2+12),0,r,"x"))
        part(f"hub_{hand}",hub,(.63,.69,.71),"Steel / aluminum concept")
        for n,y in enumerate((-l*.34,l*.34)):
            part(f"caster_{hand}_{n}",cyl(49,55,side*w*.28,y,49,"x"),(.24,.31,.35),"Caster wheel placeholder")
    for name,y in (("front",l/2-27),("rear",-l/2+27)):
        part(name+"_crossbar",box(w-95,38,50,0,y,136),(.48,.58,.62),"Aluminum extrusion")
    part("battery_pack",box(306,285,100,0,-l*.20,175),(.72,.56,.21),"48 V / 20 Ah Li-ion concept")
    part("controller_enclosure",box(315,215,65,0,l*.20,183),(.19,.48,.44),"Control PCB enclosure")
    part("cover",box(w-44,l-44,18,0,0,245),(.18,.65,.56),"Formed sheet metal")
    for side in (-1,1):
        part(f"bumper_{side}",box(w-15,53,55,0,side*(l/2-25),156),(.13,.20,.24),"Elastomer bumper")
    lift=box(w*.72,l*.71,24,0,0,307)
    for x in (-w*.26,w*.26):
        for y in (-l*.24,l*.24): lift=lift.cut(cyl(8,30,x,y,307))
    part("lift_plate",lift,(.63,.73,.72),"Aluminum lift platform")
    part("sensor_mast",cyl(29,64,0,-l*.27,295),(.20,.27,.33),"Sensor support")
    part("lidar_enclosure",cyl(76,65,0,-l*.27,360),(.16,.22,.26),"2D LiDAR placeholder")
    part("lidar_cap",cyl(75,12,0,-l*.27,397),(.57,.76,.73),"Polycarbonate cover")
    assembly.save(str(out/"iw-amr-01.step"),mode="default")
    compound=cq.Compound.makeCompound([s for _,s,_,_ in parts])
    cq.exporters.export(compound,str(out/"iw-amr-01.stl"),tolerance=0.9,angularTolerance=0.24)
    bb=compound.BoundingBox()
    # BOM is an intentionally unpriced, quantity-accurate concept inventory.
    with (out/"bom.csv").open("w",newline="") as f:
        writer=csv.writer(f);writer.writerow(["part","quantity","material_or_component","status"])
        for name,_,material,qty in parts:writer.writerow([name,qty,material,"CONCEPT / NOT SOURCED"])
    report={"units":"mm","parameters":config,"part_count":len(parts),"all_solids_valid":all(s.isValid() for _,s,_,_ in parts),
        "bounding_box_mm":{"x":round(bb.xlen,2),"y":round(bb.ylen,2),"z":round(bb.zlen,2)},
        "geometry_check":"CAD kernel topology and positive volume only; no structural FEA, clearances, tolerance stack, manufacturability or physical validation."}
    (out/"cad-validation.json").write_text(json.dumps(report,indent=2))
    # Robot description: ROS-style SI units, fixed components and two continuous drive joints.
    x=.001*w/2+.012;length=l/1000;radius=r/1000
    def robot_link(name,geometry,mass,origin="0 0 0"):
        # Placeholder inertial moments, deliberately identified as such in the docs.
        return f'<link name="{name}"><inertial><origin xyz="0 0 0"/><mass value="{mass}"/><inertia ixx="0.1" ixy="0" ixz="0" iyy="0.1" iyz="0" izz="0.1"/></inertial><visual><origin xyz="{origin}"/><geometry>{geometry}</geometry></visual><collision><origin xyz="{origin}"/><geometry>{geometry}</geometry></collision></link>'
    urdf=['<?xml version="1.0"?>','<!-- SI units; concept robot description with approximate inertials; not a ROS driver. -->','<robot name="iw_amr_01">',
          robot_link("base_link",f'<box size="{w/1000} {length} 0.22"/>',46,"0 0 0.15")]
    for side,sgn in (("left",-1),("right",1)):
        wheel=f"{side}_wheel"
        urdf.append(robot_link(wheel,f'<cylinder radius="{radius}" length="0.08"/>',4))
        urdf.append(f'<joint name="{side}_wheel_joint" type="continuous"><parent link="base_link"/><child link="{wheel}"/><origin xyz="{sgn*x} 0 {radius}" rpy="0 1.57079632679 0"/><axis xyz="0 0 1"/></joint>')
    urdf.append(robot_link("lidar_link",'<cylinder radius="0.076" length="0.065"/>',1))
    urdf.append('<joint name="lidar_mount" type="fixed"><parent link="base_link"/><child link="lidar_link"/><origin xyz="0 -0.24 0.36"/></joint>')
    urdf.append(robot_link("lift_link",f'<box size="{w*.00072} {l*.00071} 0.024"/>',3))
    urdf.append('<joint name="lift_joint" type="prismatic"><parent link="base_link"/><child link="lift_link"/><origin xyz="0 0 0.307"/><axis xyz="0 0 1"/><limit lower="0" upper="0.075" effort="650" velocity="0.04"/></joint>')
    urdf.append("</robot>");(out/"iw-amr-01.urdf").write_text("\n".join(urdf))
    print(json.dumps(report,indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--config",type=Path);p.add_argument("--out",default="web/assets");a=p.parse_args()
    config=DEFAULT| (json.loads(a.config.read_text()) if a.config else {})
    generate(config,a.out)
