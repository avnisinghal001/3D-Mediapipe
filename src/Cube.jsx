import React, { useRef, useState, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

function Cube({ gestureZoom = 0, handCursorHover = false, pinchRotation = { x: 0, y: 0 } }) {
  const meshRef = useRef()
  const [hovered, setHover] = useState(false)
  const [keys, setKeys] = useState({})
  const { camera } = useThree()
  
  // Lerping states for smooth transitions
  const [currentRotation, setCurrentRotation] = useState({ x: 0, y: 0 })
  const [targetRotation, setTargetRotation] = useState({ x: 0, y: 0 })
  const [currentScale, setCurrentScale] = useState(1)
  const [targetScale, setTargetScale] = useState(1)
  const [currentHoverScale, setCurrentHoverScale] = useState(1)
  const [targetHoverScale, setTargetHoverScale] = useState(1)
  
  // Lerping timing presets - Choose your preferred speed
  const TIMING_PRESETS = {
    INSTANT: { rotation: 0.1, scale: 0.1, hover: 0.1 },
    FAST: { rotation: 0.3, scale: 0.2, hover: 0.15 },
    NORMAL: { rotation: 0.8, scale: 0.5, hover: 0.3 },
    SLOW: { rotation: 1.5, scale: 1.0, hover: 0.6 },
    VERY_SLOW: { rotation: 3.0, scale: 2.0, hover: 1.0 }
  }
  
  // Current timing preset - change this to adjust all animations
  const CURRENT_PRESET = TIMING_PRESETS.FAST
  
  // Lerping parameters - Time-based for consistent speed regardless of framerate
  const ROTATION_LERP_TIME = CURRENT_PRESET.rotation // seconds to complete rotation transition
  const SCALE_LERP_TIME = CURRENT_PRESET.scale       // seconds to complete scale transition  
  const HOVER_LERP_TIME = CURRENT_PRESET.hover       // seconds to complete hover transition
  
  // Convert time to lerp factor based on delta time
  const getLerpFactor = (targetTime, delta) => {
    return Math.min(1, (delta * 60) / (targetTime * 60)) // Normalize for 60fps baseline
  }
  
  // Advanced easing functions for smoother animations
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3)
  const easeInOutQuad = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
  const easeOutElastic = (t) => {
    const c4 = (2 * Math.PI) / 3
    return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1
  }
  
  // Apply easing to lerp factor for different animation styles
  const getEasedLerpFactor = (targetTime, delta, easingFunction = null) => {
    const baseFactor = getLerpFactor(targetTime, delta)
    return easingFunction ? easingFunction(baseFactor) : baseFactor
  }
  
  // Update target rotation when pinchRotation changes
  useEffect(() => {
    setTargetRotation({
      x: pinchRotation.x,
      y: pinchRotation.y
    })
    if (pinchRotation.x !== 0 || pinchRotation.y !== 0) {
      console.log(`Cube target rotation updated: X:${pinchRotation.x.toFixed(2)}, Y:${pinchRotation.y.toFixed(2)}`)
    }
  }, [pinchRotation])

  // Update target scale when gestureZoom changes
  useEffect(() => {
    setTargetScale(1 + gestureZoom)
    if (gestureZoom !== 0) {
      console.log(`Cube target scale updated: ${(1 + gestureZoom).toFixed(2)}`)
    }
  }, [gestureZoom])

  // Update target hover scale when hover state changes
  useEffect(() => {
    setTargetHoverScale((hovered || handCursorHover) ? 1.1 : 1)
    if (handCursorHover) {
      console.log("Hand cursor hovering over cube!")
    }
  }, [hovered, handCursorHover])
  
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
  
  // Animation with smooth time-based lerping and keyboard controls
  useFrame((state, delta) => {
    if (meshRef.current) {
      // Calculate time-based lerp factors with different easing styles
      const rotationLerpFactor = getEasedLerpFactor(ROTATION_LERP_TIME, delta, easeOutCubic)
      const scaleLerpFactor = getEasedLerpFactor(SCALE_LERP_TIME, delta, easeInOutQuad)
      const hoverLerpFactor = getEasedLerpFactor(HOVER_LERP_TIME, delta, easeOutElastic)
      
      // Smooth lerping for rotation
      const newRotation = {
        x: THREE.MathUtils.lerp(currentRotation.x, targetRotation.x, rotationLerpFactor),
        y: THREE.MathUtils.lerp(currentRotation.y, targetRotation.y, rotationLerpFactor)
      }
      setCurrentRotation(newRotation)
      meshRef.current.rotation.x = newRotation.x
      meshRef.current.rotation.y = newRotation.y
      
      // Smooth lerping for gesture zoom scale
      const newScale = THREE.MathUtils.lerp(currentScale, targetScale, scaleLerpFactor)
      setCurrentScale(newScale)
      
      // Smooth lerping for hover scale
      const newHoverScale = THREE.MathUtils.lerp(currentHoverScale, targetHoverScale, hoverLerpFactor)
      setCurrentHoverScale(newHoverScale)
      
      // Apply combined scale (gesture zoom * hover effect)
      meshRef.current.scale.setScalar(newScale * newHoverScale)
      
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
      onPointerOver={(event) => setHover(true)}
      onPointerOut={(event) => setHover(false)}
      material={materials}
    >
      <boxGeometry args={[2, 2, 2]} />
    </mesh>
  )
}

export default Cube
