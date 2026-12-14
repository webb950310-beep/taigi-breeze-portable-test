#include <stdio.h>
int main(void){
  __builtin_cpu_init();
  puts(__builtin_cpu_supports("avx2") && __builtin_cpu_supports("f16c") &&
       __builtin_cpu_supports("fma") && __builtin_cpu_supports("bmi2") &&
       __builtin_cpu_supports("sse4.2") ? "fast" : "base");
  return 0;
}
