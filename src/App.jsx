import React, { useState, useCallback } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import Cube from './Cube'
import MasterHandControl from './MasterHandControl'
import CursorInteractionManager from './CursorInteractionManager'
import TestControls from './TestControls'
import './App.css'

function App() {
  const [gestureZoom, setGestureZoom] = useState(0)
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 })
  const [handCursorHover, setHandCursorHover] = useState(false)
  const [pinchRotation, setPinchRotation] = useState({ x: 0, y: 0 })
  
  // Panel visibility states
  const [leftPanelVisible, setLeftPanelVisible] = useState(true)
  const [rightPanelVisible, setRightPanelVisible] = useState(true)
  
  const handleGestureChange = useCallback((action, confidence) => {
    console.log(`App received gesture: ${action} with confidence: ${confidence}`)
    
    if (action === 'expand') {
      const newZoom = Math.min(gestureZoom + 0.2, 3.0)
      console.log(`Expanding to zoom level: ${newZoom}`)
      setGestureZoom(newZoom)
    } else if (action === 'contract') {
      const newZoom = Math.max(gestureZoom - 0.2, -0.8)
      console.log(`Contracting to zoom level: ${newZoom}`)
      setGestureZoom(newZoom)
    } else if (action === 'reset') {
      console.log(`Resetting zoom to 0`)
      setGestureZoom(0)
    }
  }, [gestureZoom])

  // Handle hand cursor movement
  const handleCursorMove = useCallback((x, y) => {
    setCursorPosition({ x, y })
  }, [])

  // Handle hand cursor hover over cube
  const handleCubeHover = useCallback((isHovering, point) => {
    setHandCursorHover(isHovering)
    if (isHovering) {
      console.log("Hand cursor hovering over cube at:", point)
    }
  }, [])

  // Handle pinch rotation
  const handlePinchRotation = useCallback((rotationX, rotationY) => {
    setPinchRotation({ x: rotationX, y: rotationY })
  }, [])

  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <Canvas
        camera={{ position: [0, 0, 6], fov: 75 }}
        style={{ background: '#1a1a1a' }}
      >
        {/* Ambient light for overall illumination */}
        <ambientLight intensity={0.5} />
        
        {/* Directional light for better visibility */}
        <directionalLight position={[10, 10, 5]} intensity={1} />
        
        {/* The rotating cube with gesture-controlled zoom and pinch rotation */}
        <Cube 
          gestureZoom={gestureZoom} 
          handCursorHover={handCursorHover}
          pinchRotation={pinchRotation}
        />
        
        {/* Hand cursor interaction manager */}
        <CursorInteractionManager 
          cursorX={cursorPosition.x} 
          cursorY={cursorPosition.y} 
          onCubeHover={handleCubeHover} 
        />
        
        {/* OrbitControls for mouse interaction - rotation, zoom, pan */}
        <OrbitControls
          enableDamping={true}
          dampingFactor={0.05}
          enableZoom={true}
          enableRotate={true}
          enablePan={true}
          minDistance={2}
          maxDistance={20}
          minPolarAngle={0}
          maxPolarAngle={Math.PI}
        />
      </Canvas>
      
      {/* Instructions overlay - Left Panel */}
      {leftPanelVisible && (
        <div style={{
          position: 'absolute',
          top: 20,
          left: 20,
          color: 'white',
          fontFamily: 'Arial, sans-serif',
          fontSize: '14px',
          background: 'rgba(0, 0, 0, 0.8)',
          padding: '15px',
          borderRadius: '12px',
          zIndex: 100,
          maxWidth: '380px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
          border: '1px solid rgba(255, 255, 255, 0.1)'
        }}>
          {/* Close button */}
          <button
            onClick={() => setLeftPanelVisible(false)}
            style={{
              position: 'absolute',
              top: '8px',
              right: '8px',
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              borderRadius: '50%',
              width: '24px',
              height: '24px',
              color: 'white',
              cursor: 'pointer',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => e.target.style.background = 'rgba(255, 255, 255, 0.2)'}
            onMouseLeave={(e) => e.target.style.background = 'rgba(255, 255, 255, 0.1)'}
          >
            ×
          </button>
          
          <h3 style={{ margin: '0 0 10px 0', color: '#FFD700' }}>🎮 Master Hand Control Active!</h3>
        <p style={{ margin: '5px 0' }}>🖱️ <strong>Mouse:</strong></p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Left click + drag: Rotate</p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Right click + drag: Pan</p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Scroll wheel: Zoom in/out</p>
        <p style={{ margin: '5px 0' }}>✋ <strong>Hand Gestures:</strong></p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Open palm: Expand cube</p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Closed fist: Contract cube</p>
        <p style={{ margin: '5px 0' }}>👆 <strong>Hand Cursor:</strong></p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Point index finger: Control cursor</p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Hover 5 seconds: Auto-click</p>
        <p style={{ margin: '5px 0' }}>🤏 <strong>Pinch Rotation:</strong></p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Pinch thumb+index: Activate rotation</p>
        <p style={{ margin: '2px 0 5px 20px' }}>• Move hand: Rotate cube smoothly</p>
        <p style={{ margin: '5px 0', backgroundColor: 'rgba(0,255,0,0.2)', padding: '5px', borderRadius: '3px' }}>
          📏 <strong>Gesture Zoom:</strong> {gestureZoom.toFixed(2)} 
          <br />
          <small>Scale: {(1 + gestureZoom).toFixed(2)}x</small>
          <br />
          <small>Rotation: X:{pinchRotation.x.toFixed(2)} Y:{pinchRotation.y.toFixed(2)}</small>
        </p>
        <p style={{ fontSize: '12px', color: '#9CF', marginTop: '10px' }}>
          📹 <strong>Single Camera Feed:</strong> All gestures unified!
        </p>
        </div>
      )}
      
      {/* Left panel reopen button - when panel is hidden */}
      {!leftPanelVisible && (
        <button
          onClick={() => setLeftPanelVisible(true)}
          style={{
            position: 'absolute',
            top: '20px',
            left: '20px',
            background: 'rgba(0, 0, 0, 0.8)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            borderRadius: '8px',
            width: '40px',
            height: '40px',
            color: 'white',
            cursor: 'pointer',
            fontSize: '18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            transition: 'all 0.2s ease',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)'
          }}
          onMouseEnter={(e) => {
            e.target.style.background = 'rgba(255, 215, 0, 0.8)'
            e.target.style.transform = 'scale(1.05)'
          }}
          onMouseLeave={(e) => {
            e.target.style.background = 'rgba(0, 0, 0, 0.8)'
            e.target.style.transform = 'scale(1)'
          }}
          title="Show Controls"
        >
          🎮
        </button>
      )}
      
      {/* Master Hand Control - Single unified component */}
      <MasterHandControl 
        onGestureChange={handleGestureChange}
        onCursorMove={handleCursorMove}
        onRotationChange={handlePinchRotation}
        rightPanelVisible={rightPanelVisible}
        onToggleRightPanel={setRightPanelVisible}
      />
      
      {/* Test Controls for debugging */}
      <TestControls onGestureChange={handleGestureChange} />
    </div>
  )
}

export default App
