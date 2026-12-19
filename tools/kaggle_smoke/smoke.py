# Kaggle GPU smoke test: can we compile/run C++, CUDA, and headless OpenGL (EGL)?
import subprocess, textwrap, os

def sh(cmd):
    print(f"\n$ {cmd}", flush=True)
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    print((r.stdout + r.stderr)[-4000:], flush=True)
    return r.returncode

sh("nvidia-smi")
sh("echo NVIDIA_DRIVER_CAPABILITIES=$NVIDIA_DRIVER_CAPABILITIES")
sh("g++ --version | head -1; cmake --version | head -1; nvcc --version | tail -2")

os.makedirs("/kaggle/working/t", exist_ok=True)
os.chdir("/kaggle/working/t")

open("hello.cpp", "w").write('#include <cstdio>\nint main(){std::puts("C++ OK");}\n')
sh("g++ -O2 -std=c++17 hello.cpp -o hello && ./hello")

open("k.cu", "w").write(textwrap.dedent("""
    #include <cstdio>
    __global__ void f(float* a){ a[threadIdx.x] = threadIdx.x * 2.f; }
    int main(){ float* d; cudaMalloc(&d, 32*4); f<<<1,32>>>(d);
      float h[32]; cudaMemcpy(h, d, 128, cudaMemcpyDeviceToHost);
      printf("CUDA OK: h[31]=%f\\n", h[31]); }
"""))
sh("nvcc -O2 k.cu -o k && ./k")

# Headless OpenGL via EGL
sh("ls /usr/lib/x86_64-linux-gnu/ | grep -iE 'EGL|GLX|nvidia' | head -40")
sh("ls /usr/share/glvnd/egl_vendor.d/ 2>&1")
sh("apt-get -qq update >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get -qq install -y libegl-dev libgl-dev libgles-dev libglvnd-dev >/dev/null 2>&1; echo apt done $?")

open("egl.cpp", "w").write(textwrap.dedent("""
    #include <EGL/egl.h>
    #include <EGL/eglext.h>
    #include <GL/gl.h>
    #include <cstdio>
    int main(){
      EGLDisplay dpy = eglGetDisplay(EGL_DEFAULT_DISPLAY);
      // Prefer an explicit NVIDIA device if available
      auto qd = (PFNEGLQUERYDEVICESEXTPROC)eglGetProcAddress("eglQueryDevicesEXT");
      auto gpd = (PFNEGLGETPLATFORMDISPLAYEXTPROC)eglGetProcAddress("eglGetPlatformDisplayEXT");
      if (qd && gpd) { EGLDeviceEXT devs[8]; EGLint n=0; qd(8, devs, &n);
        printf("EGL devices: %d\\n", n);
        if (n > 0) dpy = gpd(EGL_PLATFORM_DEVICE_EXT, devs[0], nullptr); }
      EGLint maj, min;
      if (!eglInitialize(dpy, &maj, &min)) { printf("eglInitialize FAILED 0x%x\\n", eglGetError()); return 1; }
      printf("EGL %d.%d vendor=%s\\n", maj, min, eglQueryString(dpy, EGL_VENDOR));
      EGLint ca[] = {EGL_SURFACE_TYPE, EGL_PBUFFER_BIT, EGL_RENDERABLE_TYPE, EGL_OPENGL_BIT, EGL_NONE};
      EGLConfig cfg; EGLint nc; eglChooseConfig(dpy, ca, &cfg, 1, &nc);
      EGLint pa[] = {EGL_WIDTH, 64, EGL_HEIGHT, 64, EGL_NONE};
      EGLSurface s = eglCreatePbufferSurface(dpy, cfg, pa);
      eglBindAPI(EGL_OPENGL_API);
      EGLint cx[] = {EGL_CONTEXT_MAJOR_VERSION, 4, EGL_CONTEXT_MINOR_VERSION, 5, EGL_CONTEXT_OPENGL_PROFILE_MASK, EGL_CONTEXT_OPENGL_CORE_PROFILE_BIT, EGL_NONE};
      EGLContext c = eglCreateContext(dpy, cfg, EGL_NO_CONTEXT, cx);
      if (!c || !eglMakeCurrent(dpy, s, s, c)) { printf("context FAILED 0x%x\\n", eglGetError()); return 1; }
      printf("GL_RENDERER=%s\\nGL_VERSION=%s\\n", glGetString(GL_RENDERER), glGetString(GL_VERSION));
    }
"""))
sh("g++ egl.cpp -o egl -lEGL -lGL && ./egl")
sh("cat /proc/cpuinfo | grep 'model name' | head -1; nproc; free -g | head -2")
