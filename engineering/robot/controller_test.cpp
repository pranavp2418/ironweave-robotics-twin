#include "controller.hpp"
#include <cassert>
#include <iostream>
using namespace iw;
int main(){
  DriveController c;Inputs in;in.linear_mps=1.2;auto o=c.tick(in);assert(!o.inhibited&&o.left_radps>0&&o.left_radps<1);
  for(int j=0;j<200;j++){o=c.tick(in);}assert(std::abs(o.left_radps-10)<1e-8);
  in.yaw_radps=.5;for(int j=0;j<100;j++)o=c.tick(in);assert(o.left_radps<o.right_radps);
  in.lidar_ok=false;o=c.tick(in);assert(o.inhibited&&o.left_radps==0&&o.right_radps==0&&(o.fault_bits&2));
  in.lidar_ok=true;o=c.tick(in);assert(o.inhibited);in.reset=true;o=c.tick(in);assert(!o.inhibited);
  in.reset=false;in.heartbeat_age_s=.3;o=c.tick(in);assert(o.inhibited&&(o.fault_bits&4));
  in.heartbeat_age_s=0;in.reset=true;o=c.tick(in);assert(!o.inhibited);
  in.estop=true;o=c.tick(in);assert(o.inhibited&&(o.fault_bits&1));
  in.estop=false;in.reset=true;in.wheel_radius_m=0;o=c.tick(in);assert(o.inhibited&&(o.fault_bits&64));
  auto p=integrate({},5,5,.12,.744,1);assert(std::abs(p.x-.6)<1e-9&&std::abs(p.yaw)<1e-9);
  std::cout<<"Controller: acceleration, steering, sensor latch, manual reset, heartbeat, E-stop, invalid input, odometry PASS\n";
}
