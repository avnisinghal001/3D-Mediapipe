import React, { useRef, useEffect, useState, useCallback } from 'react'
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

const PinchRotationControl = ({ onRotationChange }) => {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const handLandmarkerRef = useRef(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [isPinching, setIsPinching] = useState(false)
  const [pinchStartPosition, setPinchStartPosition] = useState(null)
  const [currentHandPosition, setCurrentHandPosition] = useState(null)
  const [rotationDelta, setRotationDelta] = useState({ x: 0, y: 0 })
  
  // Use refs for real-time values to avoid re-render dependencies
  const smoothedRotationRef = useRef({ x: 0, y: 0 })
  const [smoothedRotation, setSmoothedRotation] = useState({ x: 0, y: 0 })
  
  // Ultra-optimized parameters for real-time rotation
  const SMOOTHING_FACTOR = 0.3 // Smoother interpolation for fluid rotation
  const GESTURE_AREA_MULTIPLIER = 35 // Ultra-high sensitivity for small movements
  const PINCH_THRESHOLD = 0.08 // Precise pinch detection
  const ROTATION_SPEED = 6 // More powerful rotation multiplier for dramatic effect

  // Initialize MediaPipe Hand Landmarker for pinch detection
  useEffect(() => {
    const initializePinchDetector = async () => {
      try {
        console.log("Initializing Pinch Rotation Control...")
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
        )
        
        const handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.7, // Higher for stability
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        })

        handLandmarkerRef.current = handLandmarker
        setIsInitialized(true)
        console.log("Pinch Rotation Control initialized successfully!")
      } catch (error) {
        console.error("Error initializing Pinch Rotation Control:", error)
        // Try CPU fallback
        try {
          const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
          )
          const handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
              delegate: "CPU"
            },
            runningMode: "VIDEO",
            numHands: 1,
            minHandDetectionConfidence: 0.7,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
          })
          handLandmarkerRef.current = handLandmarker
          setIsInitialized(true)
          console.log("Pinch Rotation Control initialized with CPU!")
        } catch (cpuError) {
          console.error("Failed to initialize Pinch Rotation Control with CPU:", cpuError)
        }
      }
    }

    initializePinchDetector()
  }, [])

  // Setup camera for pinch detection
  useEffect(() => {
    const setupCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 }
        })
        
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play()
        }
      } catch (error) {
        console.error("Error accessing camera for pinch detection:", error)
      }
    }

    setupCamera()

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = videoRef.current.srcObject.getTracks()
        tracks.forEach(track => track.stop())
      }
    }
  }, [])

  // Calculate distance between two landmarks
  const calculateDistance = (landmark1, landmark2) => {
    const dx = landmark1.x - landmark2.x
    const dy = landmark1.y - landmark2.y
    const dz = landmark1.z - landmark2.z
    return Math.sqrt(dx * dx + dy * dy + dz * dz)
  }

  // Ultra-fast pinch detection - minimal computation
  const isPinchGesture = (landmarks) => {
    if (!landmarks || landmarks.length < 21) return false

    const thumbTip = landmarks[4]   // Thumb tip
    const indexTip = landmarks[8]   // Index finger tip
    
    // Simplified distance calculation for speed
    const dx = thumbTip.x - indexTip.x
    const dy = thumbTip.y - indexTip.y
    const distance2D = Math.sqrt(dx * dx + dy * dy) // Skip Z for performance
    
    return distance2D < PINCH_THRESHOLD
  }

  // Get hand center position (palm center)
  const getHandCenterPosition = (landmarks) => {
    if (!landmarks || landmarks.length < 21) return null

    // Use wrist and middle finger MCP as reference points
    const wrist = landmarks[0]
    const middleMcp = landmarks[9]
    
    return {
      x: (wrist.x + middleMcp.x) / 2,
      y: (wrist.y + middleMcp.y) / 2,
      z: (wrist.z + middleMcp.z) / 2
    }
  }

  // Detect pinch gesture and hand movement
  const detectPinchRotation = useCallback(() => {
    if (!handLandmarkerRef.current || !videoRef.current || !isInitialized) {
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current
    
    if (video.readyState >= 2) {
      const now = performance.now()
      
      try {
        const results = handLandmarkerRef.current.detectForVideo(video, now)
        
        // Clear canvas and draw video
        const ctx = canvas.getContext('2d')
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.save()
        ctx.scale(-1, 1)
        ctx.translate(-canvas.width, 0)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        ctx.restore()

        if (results.landmarks && results.landmarks.length > 0) {
          const landmarks = results.landmarks[0]
          const pinching = isPinchGesture(landmarks)
          const handCenter = getHandCenterPosition(landmarks)
          
          setIsPinching(pinching)
          setCurrentHandPosition(handCenter)

          if (pinching) {
            if (!pinchStartPosition && handCenter) {
              // Start pinch - record starting position
              setPinchStartPosition(handCenter)
              console.log("Pinch started - recording position")
            } else if (pinchStartPosition && handCenter) {
              // ULTRA-FAST, DIRECT rotation calculation
              const deltaX = (handCenter.x - pinchStartPosition.x) * GESTURE_AREA_MULTIPLIER
              const deltaY = (handCenter.y - pinchStartPosition.y) * GESTURE_AREA_MULTIPLIER
              
              // Direct rotation calculation
              const targetRotation = { 
                x: deltaY * ROTATION_SPEED, 
                y: deltaX * ROTATION_SPEED 
              }
              
              // Fixed variable shadowing - use different variable name
              const newSmoothedRotation = {
                x: smoothedRotationRef.current.x + (targetRotation.x - smoothedRotationRef.current.x) * SMOOTHING_FACTOR,
                y: smoothedRotationRef.current.y + (targetRotation.y - smoothedRotationRef.current.y) * SMOOTHING_FACTOR
              }
              
              // Update both ref and state
              smoothedRotationRef.current = newSmoothedRotation
              setSmoothedRotation(newSmoothedRotation)
              setRotationDelta(newSmoothedRotation)
              
              if (onRotationChange) {
                onRotationChange(newSmoothedRotation.x, newSmoothedRotation.y)
              }
              
              console.log(`FAST pinch rotation - X: ${newSmoothedRotation.x.toFixed(3)}, Y: ${newSmoothedRotation.y.toFixed(3)}`)
            }

            // Draw pinch indicator
            const thumbTip = landmarks[4]
            const indexTip = landmarks[8]
            
            // Draw connection between thumb and index
            ctx.strokeStyle = '#FFD700'
            ctx.lineWidth = 4
            ctx.beginPath()
            ctx.moveTo((1 - thumbTip.x) * canvas.width, thumbTip.y * canvas.height)
            ctx.lineTo((1 - indexTip.x) * canvas.width, indexTip.y * canvas.height)
            ctx.stroke()
            
            // Draw pinch points
            ctx.fillStyle = '#FFD700'
            ctx.beginPath()
            ctx.arc((1 - thumbTip.x) * canvas.width, thumbTip.y * canvas.height, 6, 0, 2 * Math.PI)
            ctx.fill()
            ctx.beginPath()
            ctx.arc((1 - indexTip.x) * canvas.width, indexTip.y * canvas.height, 6, 0, 2 * Math.PI)
            ctx.fill()
            
          } else {
            // Not pinching - simple, direct return to neutral
            if (pinchStartPosition) {
              setPinchStartPosition(null)
              console.log("Pinch ended - direct return to neutral")
            }
            
            // Simple decay back to zero using ref for immediate access
            const decayFactor = 0.92 // Smoother, more gradual return
            const newRotation = {
              x: smoothedRotationRef.current.x * decayFactor,
              y: smoothedRotationRef.current.y * decayFactor
            }
            
            // Update both ref and state
            smoothedRotationRef.current = newRotation
            setSmoothedRotation(newRotation)
            setRotationDelta(newRotation)
            
            if (onRotationChange && (Math.abs(newRotation.x) > 0.01 || Math.abs(newRotation.y) > 0.01)) {
              onRotationChange(newRotation.x, newRotation.y)
            }
          }

          // Draw hand landmarks
          for (let i = 0; i < landmarks.length; i++) {
            const landmark = landmarks[i]
            ctx.beginPath()
            ctx.arc((1 - landmark.x) * canvas.width, landmark.y * canvas.height, 2, 0, 2 * Math.PI)
            ctx.fillStyle = pinching ? '#FFD700' : '#FF6B6B'
            ctx.fill()
          }
          
          // Draw hand center
          if (handCenter) {
            ctx.beginPath()
            ctx.arc((1 - handCenter.x) * canvas.width, handCenter.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fillStyle = pinching ? '#00FF00' : '#FF0000'
            ctx.fill()
            ctx.strokeStyle = 'white'
            ctx.lineWidth = 2
            ctx.stroke()
          }
          
        } else {
          setIsPinching(false)
          setPinchStartPosition(null)
          setCurrentHandPosition(null)
          
          // Smooth return to neutral when no hand detected using ref
          const newSmoothedRotation = {
            x: smoothedRotationRef.current.x * 0.94, // Smoother decay
            y: smoothedRotationRef.current.y * 0.94
          }
          
          // Update both ref and state
          smoothedRotationRef.current = newSmoothedRotation
          setSmoothedRotation(newSmoothedRotation)
          setRotationDelta(newSmoothedRotation)
        }
      } catch (error) {
        console.error("Error during pinch detection:", error)
      }
    }
  }, [isInitialized, pinchStartPosition, onRotationChange]) // Removed smoothedRotation dependency

  // Run detection loop
  useEffect(() => {
    let animationFrame
    
    const runDetection = () => {
      detectPinchRotation()
      animationFrame = requestAnimationFrame(runDetection)
    }
    
    if (isInitialized) {
      runDetection()
    }
    
    return () => {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame)
      }
    }
  }, [detectPinchRotation, isInitialized])

  return (
    <div style={{
      position: 'absolute',
      top: 200, // Position below the unified hand tracking
      right: 20,
      zIndex: 100,
      background: 'rgba(0, 0, 0, 0.8)',
      padding: '10px',
      borderRadius: '8px',
      color: 'white'
    }}>
      <div style={{ marginBottom: '10px', fontSize: '14px' }}>
        <strong>🤏 Pinch Rotation Debug</strong>
        <br />
        Status: {isInitialized ? '✅ Ready' : '⏳ Initializing...'}
        <br />
        Pinching: {isPinching ? '🟢 YES' : '🔴 NO'}
        <br />
        Hand Position: {currentHandPosition ? '✅ Detected' : '❌ None'}
        <br />
        Rotation: X:{rotationDelta.x.toFixed(3)} Y:{rotationDelta.y.toFixed(3)}
        <br />
        Smoothed: X:{smoothedRotation.x.toFixed(3)} Y:{smoothedRotation.y.toFixed(3)}
        <br />
        <small>🤏 Pinch thumb+index, move to rotate</small>
        <br />
        <small style={{color: '#FFD700'}}>Threshold: {PINCH_THRESHOLD} | Sensitivity: {GESTURE_AREA_MULTIPLIER}x</small>
      </div>
      
      <div style={{ position: 'relative' }}>
        <video
          ref={videoRef}
          style={{
            width: '200px',
            height: '150px',
            borderRadius: '4px',
            display: 'none'
          }}
          muted
          playsInline
        />
        <canvas
          ref={canvasRef}
          width={200}
          height={150}
          style={{
            borderRadius: '4px',
            border: '2px solid #333'
          }}
        />
      </div>
    </div>
  )
}

export default PinchRotationControl
