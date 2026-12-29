#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
namespace iw {
// Hardware-independent controller contract; not a certified safety PLC or motor driver.
struct Inputs { double linear_mps=0, yaw_radps=0, dt_s=.02, wheel_radius_m=.12, track_m=.744,
   temperature_c=30, soc_percent=90, heartbeat_age_s=0; bool estop=false,lidar_ok=true,permit=true,reset=false; };
struct Output { double left_radps=0,right_radps=0; bool inhibited=true; uint32_t fault_bits=0; };
class DriveController {
  bool fault_latched=false; uint32_t latched_bits=0; double v=0,w=0;
public:
  Output tick(const Inputs& in){
    uint32_t bits=(in.estop?1u:0u)|(!in.lidar_ok?2u:0u)|(in.heartbeat_age_s>.25?4u:0u)|
                  (in.temperature_c>=65?8u:0u)|(in.soc_percent<=2?16u:0u)|(!in.permit?32u:0u);
    if(!std::isfinite(in.linear_mps)||!std::isfinite(in.yaw_radps)||!std::isfinite(in.dt_s)||
       !std::isfinite(in.wheel_radius_m)||!std::isfinite(in.track_m)||!std::isfinite(in.heartbeat_age_s)||
       !std::isfinite(in.temperature_c)||!std::isfinite(in.soc_percent)||in.wheel_radius_m<=0||in.track_m<=0||in.dt_s<=0||in.dt_s>.1||
       in.heartbeat_age_s<0||in.soc_percent<0||in.soc_percent>100)bits|=64u;
    if(bits){fault_latched=true;latched_bits|=bits;}
    if(in.reset&&bits==0){fault_latched=false;latched_bits=0;}
    if(fault_latched){v=w=0;return {0,0,true,latched_bits};}
    const auto approach=[](double a,double b,double step){return a+std::clamp(b-a,-step,step);};
    v=approach(v,std::clamp(in.linear_mps,-1.2,1.2),.65*in.dt_s);
    w=approach(w,std::clamp(in.yaw_radps,-1.0,1.0),1.2*in.dt_s);
    double left=(v-w*in.track_m/2)/in.wheel_radius_m,right=(v+w*in.track_m/2)/in.wheel_radius_m;
    const double k=std::max(1.0,std::max(std::abs(left),std::abs(right))/12.0);
    return {left/k,right/k,false,0};
  }
};
struct Pose{double x=0,y=0,yaw=0;};
inline Pose integrate(Pose p,double left_radps,double right_radps,double radius,double track,double dt){
  double v=radius*(left_radps+right_radps)/2,w=radius*(right_radps-left_radps)/track;
  p.x+=v*std::cos(p.yaw+w*dt/2)*dt;p.y+=v*std::sin(p.yaw+w*dt/2)*dt;p.yaw+=w*dt;return p;
}
}
