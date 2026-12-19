cmake_minimum_required(VERSION 3.20)
project(FurAcrossScales LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE)
endif()

# ---------------------------------------------------------------- dependencies
# Third-party code (not our core work, must be listed in the report):
#   GLFW (window/input), glm (math), Dear ImGui (UI), cgltf (glTF loading),
#   stb_image / stb_image_write (image IO), glad (GL loader, generated, in third_party/).
include(FetchContent)
set(FETCHCONTENT_QUIET OFF)

set(GLFW_BUILD_DOCS OFF CACHE BOOL "" FORCE)
set(GLFW_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(GLFW_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(GLFW_INSTALL OFF CACHE BOOL "" FORCE)

FetchContent_Declare(glfw  GIT_REPOSITORY https://github.com/glfw/glfw.git        GIT_TAG 3.4     GIT_SHALLOW TRUE)
FetchContent_Declare(glm   GIT_REPOSITORY https://github.com/g-truc/glm.git       GIT_TAG 1.0.1   GIT_SHALLOW TRUE)
FetchContent_Declare(imgui GIT_REPOSITORY https://github.com/ocornut/imgui.git    GIT_TAG v1.91.5 GIT_SHALLOW TRUE)
FetchContent_Declare(cgltf GIT_REPOSITORY https://github.com/jkuhlmann/cgltf.git  GIT_TAG v1.14   GIT_SHALLOW TRUE)
FetchContent_Declare(stb   GIT_REPOSITORY https://github.com/nothings/stb.git     GIT_TAG master  GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(glfw glm imgui cgltf stb)

add_library(glad STATIC third_party/glad/src/gl.c)
target_include_directories(glad PUBLIC third_party/glad/include)

add_library(imgui_lib STATIC
  ${imgui_SOURCE_DIR}/imgui.cpp ${imgui_SOURCE_DIR}/imgui_draw.cpp
  ${imgui_SOURCE_DIR}/imgui_tables.cpp ${imgui_SOURCE_DIR}/imgui_widgets.cpp
  ${imgui_SOURCE_DIR}/imgui_demo.cpp
  ${imgui_SOURCE_DIR}/backends/imgui_impl_glfw.cpp
  ${imgui_SOURCE_DIR}/backends/imgui_impl_opengl3.cpp)
target_include_directories(imgui_lib PUBLIC ${imgui_SOURCE_DIR} ${imgui_SOURCE_DIR}/backends)
target_link_libraries(imgui_lib PUBLIC glfw)

# ---------------------------------------------------------------- our code
file(GLOB_RECURSE FUR_SOURCES CONFIGURE_DEPENDS src/*.cpp src/*.hpp)
add_executable(fur_app ${FUR_SOURCES})
target_include_directories(fur_app PRIVATE src ${cgltf_SOURCE_DIR} ${stb_SOURCE_DIR})
target_link_libraries(fur_app PRIVATE glad glfw glm::glm imgui_lib)
# Shaders/assets are read from the source tree so edits + hot reload (F5) work without copying.
target_compile_definitions(fur_app PRIVATE FUR_ROOT="${CMAKE_SOURCE_DIR}" GLM_ENABLE_EXPERIMENTAL)
if(MSVC)
  target_compile_options(fur_app PRIVATE /W3 /utf-8 /permissive-)
  target_compile_definitions(fur_app PRIVATE NOMINMAX _CRT_SECURE_NO_WARNINGS)
else()
  target_compile_options(fur_app PRIVATE -Wall -Wextra -Wno-unused-parameter)
endif()
