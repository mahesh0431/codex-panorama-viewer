import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type PanoramaViewerProps = {
  src: string;
};

export function PanoramaViewer({ src }: PanoramaViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, 1, 1, 1100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x101512, 1);
    mount.appendChild(renderer.domElement);

    const geometry = new THREE.SphereGeometry(500, 80, 48);
    geometry.scale(-1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const sphere = new THREE.Mesh(geometry, material);
    scene.add(sphere);

    const loader = new THREE.TextureLoader();
    loader.load(src, (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      material.map = texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    });

    let yaw = 0;
    let pitch = 0;
    let targetYaw = 0;
    let targetPitch = 0;
    let pointerDown = false;
    let startX = 0;
    let startY = 0;
    let startYaw = 0;
    let startPitch = 0;
    let frame = 0;

    const resize = () => {
      const rect = mount.getBoundingClientRect();
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / Math.max(rect.height, 1);
      camera.updateProjectionMatrix();
    };

    const render = () => {
      targetYaw += pointerDown ? 0 : 0.00055;
      yaw += (targetYaw - yaw) * 0.12;
      pitch += (targetPitch - pitch) * 0.12;
      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };

    const onPointerDown = (event: PointerEvent) => {
      pointerDown = true;
      setIsDragging(true);
      startX = event.clientX;
      startY = event.clientY;
      startYaw = targetYaw;
      startPitch = targetPitch;
      renderer.domElement.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointerDown) return;
      targetYaw = startYaw - (event.clientX - startX) * 0.005;
      targetPitch = THREE.MathUtils.clamp(startPitch - (event.clientY - startY) * 0.005, -1.25, 1.25);
    };

    const onPointerUp = (event: PointerEvent) => {
      pointerDown = false;
      setIsDragging(false);
      renderer.domElement.releasePointerCapture(event.pointerId);
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      camera.fov = THREE.MathUtils.clamp(camera.fov + event.deltaY * 0.04, 38, 92);
      camera.updateProjectionMatrix();
    };

    resize();
    render();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      material.map?.dispose();
      material.dispose();
      geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [src]);

  return (
    <div ref={mountRef} className={`panorama-viewer ${isDragging ? 'is-dragging' : ''}`}>
      <div className="viewer-hint">Drag to look around · Scroll to zoom</div>
    </div>
  );
}
