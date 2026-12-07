import { Canvas, useFrame  } from "@react-three/fiber";
import { useGLTF, OrthographicCamera, DragControls, useTexture } from "@react-three/drei";
import{useEffect, useRef, useMemo} from "react";
import {useControls, folder} from "leva";
import * as THREE from "three";

import { lazy, Suspense } from "react";

const Chat  = import.meta.env.DEV ? lazy(() => import("./Chat.jsx"))  : () => null;
const Agent = import.meta.env.DEV ? lazy(() => import("./Agent.jsx")) : () => null;
const RAG   = import.meta.env.DEV ? lazy(() => import("./RAG.jsx"))   : () => null;

{import.meta.env.DEV && <Chat />}
{import.meta.env.DEV && <Agent />}
{import.meta.env.DEV && <RAG />}

function SceneBackground() {
  const texture = useTexture('assets/frutiger.jpg');

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
  }, [texture]);

  return (
    <primitive
      object={texture}
      attach="background"
    />
  );
}

function Model2D({color, metalness, roughness, transmission, thickness, ior, transparent, opacity}) {
  const { scene } = useGLTF("assets/msn.glb");

  const clonedScene = useMemo(()=>scene.clone(), [scene]);


useEffect(()=>{
    clonedScene.traverse((child)=>{
      if(child.isMesh){
        child.material = new THREE.MeshPhysicalMaterial({
        color: color,
        metalness: metalness,
        roughness: roughness,
        transmission: transmission,
        thickness: thickness,
        ior: ior,
        transparent: transparent,
        opacity: opacity
      });
      }
    });
  }, [clonedScene, 
      color, 
      metalness,
      roughness,
      transmission,
      thickness,
      ior,
      transparent,
      opacity]);

  return (
    <primitive
      object={clonedScene}
    />
  );
}
function Shaders(){

  const boxRef =useRef();

  const [controls, set] = useControls(()=>({
        Controls: folder ({
          position:{ 
        x:0,
        y:0,
        z:0
        },
        color: {
          value: '#00bfff'
        },
        speed: {
          value: 0,
          min: 0.00,
          max: 0.02,
          step:0.001
        },
        metalness: {
          value: 0
        },
          roughness: {
          value: 0
        },
          transmission: {
          value: 1
        },
          thickness: {
          value: 0.5,
          min: 0.00,
          max: 1,
          step:0.001
        },
          ior: {
          value: 3,
          min: 1,
          max: 10,
          step:0.001
        },
          Transparency: folder({
              transparent: {
              value: false
            },
              opacity:  {
              value: 1,
              min: 0.00,
              max: 1,
              step:0.001
            }
          },
        {collapsed: true})
      }, {collapsed: true})
  }));
  

  useFrame(()=>{
    if (boxRef.current){
    boxRef.current.rotation.x += controls.speed;
    boxRef.current.rotation.y += controls.speed;
    boxRef.current.rotation.z += controls.speed;
    }
  });
  return  (
          <DragControls onDrag={() => {
            if(!boxRef.current) return;
            set({
              position: {
                x: boxRef.current.position.x,
                y: boxRef.current.position.y,
                z: boxRef.current.position.z
              }
            });

          }}>
          <group 
            ref= {boxRef}
            position = {[controls.position.x, controls.position.y, controls.position.z]}
              >
            {/* <boxGeometry args ={[2,2,2]}></boxGeometry>
            <meshToonMaterial color = {color}></meshToonMaterial> */}
            <Model2D color = {controls.color} 
            metalness= {controls.metalness} 
            roughness= {controls.roughness} 
            transmission= {controls.transmission} 
            thickness= {controls.thickness}
            ior= {controls.ior}
            transparent= {controls.transparent}
            opacity= {controls.opacity} />

            
          </group>
          </DragControls>
          );
}
useGLTF.preload("assets/msn.glb")

export default function App() {
  return (<div id="canvas-container">
    

    <Canvas
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          pointerEvents:"auto"
        }}>
        <OrthographicCamera
        makeDefault
        position={[0, 0, 10]}
        zoom={100}
        />
        <SceneBackground></SceneBackground>
        <Shaders />
      <ambientLight intensity={0.5}/>
      <directionalLight intensity={1} position={[2,5,1]}></directionalLight>
    </Canvas>
    <Suspense fallback={null}>
      <Chat />
      <Agent />
      <RAG />
    </Suspense>
    </div>
  );
}