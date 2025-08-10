import React, { useRef, useState, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

function Cube({ gestureZoom = 0, handCursorHover = false, pinchRotation = { x: 0, y: 0 } }) {
  const meshRef = useRef()
  const [hovered, setHover] = useState(false)
  const [keys, setKeys] = useState({})
  const { camera } = useThree()
  const [baseScale, setBaseScale] = useState(1)
  const [baseRotation, setBaseRotation] = useState({ x: 0, y: 0 })
  
  // Debug gesture zoom changes
  useEffect(() => {
    if (gestureZoom !== 0) {
      console.log(`Cube received gestureZoom: ${gestureZoom}`)
    }
  }, [gestureZoom])

  // Debug hand cursor hover
  useEffect(() => {
    if (handCursorHover) {
      console.log("Hand cursor hovering over cube!")
    }
  }, [handCursorHover])

  // Debug pinch rotation
  useEffect(() => {
    if (pinchRotation.x !== 0 || pinchRotation.y !== 0) {
      console.log(`Cube received pinch rotation: X:${pinchRotation.x.toFixed(2)}, Y:${pinchRotation.y.toFixed(2)}`)
    }
  }, [pinchRotation])
  
  // Handle keyboard events
  useEffect(() => {
    const handleKeyDown = (event) => {
      setKeys(prev => ({ ...prev, [event.code]: true }))
    }
    
    const handleKeyUp = (event) => {
      setKeys(prev => ({ ...prev, [event.code]: false }))
    }
    
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [])
  
  // Animation and keyboard controls
  useFrame((state, delta) => {
    if (meshRef.current) {
      // Auto rotation combined with pinch rotation
      meshRef.current.rotation.x = baseRotation.x + delta * 0.3 + pinchRotation.x
      meshRef.current.rotation.y = baseRotation.y + delta * 0.5 + pinchRotation.y
      
      // Update base rotation for smooth transition
      baseRotation.x += delta * 0.3
      baseRotation.y += delta * 0.5
      
      // Keyboard controls for camera
      const moveSpeed = 5
      const zoomSpeed = 3
      
      if (keys['ArrowUp']) {
        camera.position.y += moveSpeed * delta
      }
      if (keys['ArrowDown']) {
        camera.position.y -= moveSpeed * delta
      }
      if (keys['ArrowLeft']) {
        camera.position.x -= moveSpeed * delta
      }
      if (keys['ArrowRight']) {
        camera.position.x += moveSpeed * delta
      }
      if (keys['Equal'] || keys['NumpadAdd']) { // + key
        camera.position.z = Math.max(camera.position.z - zoomSpeed * delta, 2)
      }
      if (keys['Minus'] || keys['NumpadSubtract']) { // - key
        camera.position.z = Math.min(camera.position.z + zoomSpeed * delta, 20)
      }
      
      // Update camera to look at the cube
      camera.lookAt(0, 0, 0)
    }
  })

  // Create materials for each face with different colors
  const materials = [
    new THREE.MeshLambertMaterial({ color: '#ff0000' }), // Right - Red
    new THREE.MeshLambertMaterial({ color: '#00ff00' }), // Left - Green
    new THREE.MeshLambertMaterial({ color: '#0000ff' }), // Top - Blue
    new THREE.MeshLambertMaterial({ color: '#ffff00' }), // Bottom - Yellow
    new THREE.MeshLambertMaterial({ color: '#ff00ff' }), // Front - Magenta
    new THREE.MeshLambertMaterial({ color: '#00ffff' })  // Back - Cyan
  ]

  return (
    <mesh
      ref={meshRef}
      scale={(hovered || handCursorHover ? 1.1 : 1) * (1 + gestureZoom)}
      onPointerOver={(event) => setHover(true)}
      onPointerOut={(event) => setHover(false)}
      material={materials}
    >
      <boxGeometry args={[2, 2, 2]} />
    </mesh>
  )
}

export default Cube
