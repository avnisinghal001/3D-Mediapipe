import React, { useRef, useEffect, useState, useCallback } from 'react'
import { GestureRecognizer, HandLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision'

const MasterHandControl = ({ onGestureChange, onCursorMove, onRotationChange, rightPanelVisible, onToggleRightPanel }) => {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const gestureRecognizerRef = useRef(null)
  const handLandmarkerRef = useRef(null)
  const [isInitialized, setIsInitialized] = useState(false)
  
  // Gesture recognition states
  const [currentGesture, setCurrentGesture] = useState(null)
  const lastGestureTime = useRef(0)
  
  // Cursor control states with lerping
  const [isPointing, setIsPointing] = useState(false)
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 })
  const [targetCursorPosition, setTargetCursorPosition] = useState({ x: 0, y: 0 })
  const [showCursor, setShowCursor] = useState(false)
  const lastHoveredElement = useRef(null)
  
  // Hover-to-click functionality
  const [hoverStartTime, setHoverStartTime] = useState(null)
  const [hoveredElement, setHoveredElement] = useState(null)
  const [hoverProgress, setHoverProgress] = useState(0)
  const HOVER_DURATION = 1500
  
  // Pinch rotation states with enhanced smoothing
  const [isPinching, setIsPinching] = useState(false)
  const [pinchStartPosition, setPinchStartPosition] = useState(null)
  const [rotationDelta, setRotationDelta] = useState({ x: 0, y: 0 })
  const [targetRotation, setTargetRotation] = useState({ x: 0, y: 0 })
  const [smoothedRotation, setSmoothedRotation] = useState({ x: 0, y: 0 })
  
  // Enhanced lerping parameters for smoother interactions
  const TIMING_PRESETS = {
    INSTANT: { smoothing: 0.8, cursor: 0.8 },
    FAST: { smoothing: 0.35, cursor: 0.5 },
    NORMAL: { smoothing: 0.25, cursor: 0.3 },
    SLOW: { smoothing: 0.15, cursor: 0.2 },
    VERY_SLOW: { smoothing: 0.1, cursor: 0.1 }
  }
  
  // Current timing preset - change this to adjust all hand tracking smoothness
  const CURRENT_PRESET = TIMING_PRESETS.NORMAL
  
  const SMOOTHING_FACTOR = CURRENT_PRESET.smoothing // Smooth rotation interpolation 
  const CURSOR_LERP_SPEED = CURRENT_PRESET.cursor   // Smooth cursor movement
  const GESTURE_AREA_MULTIPLIER = 35 // Ultra-high sensitivity for small movements
  const PINCH_THRESHOLD = 0.08

  // Initialize MediaPipe
  useEffect(() => {
    const initializeMediaPipe = async () => {
      try {
        console.log("Initializing Master Hand Control...")
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
        )
        
        // Initialize gesture recognizer
        const gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.3,
          minHandPresenceConfidence: 0.3,
          minTrackingConfidence: 0.3
        })

        // Initialize hand landmarker
        const handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        })

        gestureRecognizerRef.current = gestureRecognizer
        handLandmarkerRef.current = handLandmarker
        setIsInitialized(true)
        console.log("Master Hand Control initialized successfully!")
      } catch (error) {
        console.error("Error initializing Master Hand Control:", error)
        // Try CPU fallback
        try {
          console.log("Trying CPU delegate...")
          const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
          )
          const gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
              delegate: "CPU"
            },
            runningMode: "VIDEO",
            numHands: 2,
            minHandDetectionConfidence: 0.3,
            minHandPresenceConfidence: 0.3,
            minTrackingConfidence: 0.3
          })
          const handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
              delegate: "CPU"
            },
            runningMode: "VIDEO",
            numHands: 1,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
          })
          gestureRecognizerRef.current = gestureRecognizer
          handLandmarkerRef.current = handLandmarker
          setIsInitialized(true)
          console.log("Master Hand Control initialized with CPU!")
        } catch (cpuError) {
          console.error("Failed to initialize with CPU delegate:", cpuError)
        }
      }
    }

    initializeMediaPipe()
  }, [])

  // Setup camera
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
        console.error("Error accessing camera:", error)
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

  // Smooth cursor lerping animation
  useEffect(() => {
    let animationFrame
    
    const updateCursorPosition = () => {
      setCursorPosition(prev => {
        const newPos = {
          x: prev.x + (targetCursorPosition.x - prev.x) * CURSOR_LERP_SPEED,
          y: prev.y + (targetCursorPosition.y - prev.y) * CURSOR_LERP_SPEED
        }
        
        // Update if position changed significantly
        if (Math.abs(newPos.x - prev.x) > 0.1 || Math.abs(newPos.y - prev.y) > 0.1) {
          if (onCursorMove) {
            onCursorMove(newPos.x, newPos.y)
          }
        }
        
        return newPos
      })
      
      animationFrame = requestAnimationFrame(updateCursorPosition)
    }
    
    if (showCursor) {
      updateCursorPosition()
    }
    
    return () => {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame)
      }
    }
  }, [showCursor, targetCursorPosition, onCursorMove, CURSOR_LERP_SPEED])

  // Utility functions
  const calculateDistance = (landmark1, landmark2) => {
    const dx = landmark1.x - landmark2.x
    const dy = landmark1.y - landmark2.y
    const dz = landmark1.z - landmark2.z
    return Math.sqrt(dx * dx + dy * dy + dz * dz)
  }

  const isPointingGesture = (landmarks) => {
    if (!landmarks || landmarks.length < 21) return false
    const indexTip = 8, indexPip = 6
    const middleTip = 12, middlePip = 10
    const ringTip = 16, ringPip = 14
    const pinkyTip = 20, pinkyPip = 18

    const indexExtended = landmarks[indexTip].y < landmarks[indexPip].y
    const middleBent = landmarks[middleTip].y > landmarks[middlePip].y
    const ringBent = landmarks[ringTip].y > landmarks[ringPip].y
    const pinkyBent = landmarks[pinkyTip].y > landmarks[pinkyPip].y

    return indexExtended && middleBent && ringBent && pinkyBent
  }

  const isPinchGesture = (landmarks) => {
    if (!landmarks || landmarks.length < 21) return false
    const thumbTip = landmarks[4]
    const indexTip = landmarks[8]
    const distance = calculateDistance(thumbTip, indexTip)
    return distance < PINCH_THRESHOLD
  }

  const getHandCenterPosition = (landmarks) => {
    if (!landmarks || landmarks.length < 21) return null
    const wrist = landmarks[0]
    const middleMcp = landmarks[9]
    return {
      x: (wrist.x + middleMcp.x) / 2,
      y: (wrist.y + middleMcp.y) / 2,
      z: (wrist.z + middleMcp.z) / 2
    }
  }

  const handToScreenCoordinates = (landmark) => {
    const screenWidth = window.innerWidth
    const screenHeight = window.innerHeight
    
    // Extended mapping parameters for better coverage
    const VERTICAL_EXTENSION = 1.5 // Extend vertical range by 50%
    const HORIZONTAL_EXTENSION = 1.2 // Extend horizontal range by 20%
    const VERTICAL_OFFSET = -0.25 // Shift mapping up to cover bottom area better

    // Mirror X coordinate to match the mirrored video display for intuitive interaction
    // When hand moves right in mirrored video, cursor moves right on screen
    const x = Math.max(0, Math.min(screenWidth, 
      (1 - landmark.x) * screenWidth * HORIZONTAL_EXTENSION
    ))
    
    // Extended vertical mapping to cover bottom area better
    const y = Math.max(0, Math.min(screenHeight, 
      (landmark.y + VERTICAL_OFFSET) * screenHeight * VERTICAL_EXTENSION
    ))

    return { x, y }
  }

  // Master detection function
  const detectAllHandActivity = useCallback(() => {
    if (!gestureRecognizerRef.current || !handLandmarkerRef.current || !videoRef.current || !isInitialized) {
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current
    
    if (video.readyState >= 2) {
      const now = performance.now()
      
      try {
        // Get both gesture and landmark results
        const gestureResults = gestureRecognizerRef.current.recognizeForVideo(video, now)
        const landmarkResults = handLandmarkerRef.current.detectForVideo(video, now)
        
        // Clear canvas and draw mirrored video
        const ctx = canvas.getContext('2d')
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.save()
        ctx.scale(-1, 1)
        ctx.translate(-canvas.width, 0)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        ctx.restore()

        if (landmarkResults.landmarks && landmarkResults.landmarks.length > 0) {
          const landmarks = landmarkResults.landmarks[0]
          
          // Mirror the landmarks to match the mirrored video display
          const mirroredLandmarks = landmarks.map(landmark => ({
            x: 1 - landmark.x,  // Mirror X coordinate
            y: landmark.y,      // Keep Y coordinate same
            z: landmark.z       // Keep Z coordinate same
          }))
          
          // Check different gestures using original landmarks (for accuracy)
          const pointing = isPointingGesture(landmarks)
          const pinching = isPinchGesture(landmarks)
          const handCenter = getHandCenterPosition(landmarks)
          
          setIsPointing(pointing)
          setIsPinching(pinching)

          // Handle cursor control (pointing) with smooth lerping
          if (pointing && !pinching) {
            const indexTip = landmarks[8]
            const screenPos = handToScreenCoordinates(indexTip)
            
            // Update target position for smooth lerping
            setTargetCursorPosition(screenPos)
            setShowCursor(true)
            
            // System cursor emulation using current lerped position
            document.body.style.cursor = 'none'
            const el = document.elementFromPoint(cursorPosition.x, cursorPosition.y)
            if (el) {
              const mouseMoveEvent = new MouseEvent('mousemove', {
                clientX: cursorPosition.x,
                clientY: cursorPosition.y,
                bubbles: true
              })
              el.dispatchEvent(mouseMoveEvent)
              
              if (lastHoveredElement.current !== el) {
                if (lastHoveredElement.current) {
                  const mouseOutEvent = new MouseEvent('mouseout', {
                    clientX: cursorPosition.x,
                    clientY: cursorPosition.y,
                    bubbles: true
                  })
                  lastHoveredElement.current.dispatchEvent(mouseOutEvent)
                }
                const mouseOverEvent = new MouseEvent('mouseover', {
                  clientX: cursorPosition.x,
                  clientY: cursorPosition.y,
                  bubbles: true
                })
                el.dispatchEvent(mouseOverEvent)
                lastHoveredElement.current = el
                
                const isClickable = el.tagName === 'BUTTON' || 
                                  el.tagName === 'A' || 
                                  el.onclick || 
                                  el.role === 'button' ||
                                  el.style.cursor === 'pointer' ||
                                  window.getComputedStyle(el).cursor === 'pointer'
                
                if (isClickable) {
                  setHoveredElement(el)
                  setHoverStartTime(Date.now())
                  setHoverProgress(0)
                } else {
                  setHoveredElement(null)
                  setHoverStartTime(null)
                  setHoverProgress(0)
                }
              }
            }
          } else {
            setShowCursor(false)
            document.body.style.cursor = ''
            lastHoveredElement.current = null
            setHoveredElement(null)
            setHoverStartTime(null)
            setHoverProgress(0)
          }

          // Handle pinch rotation with enhanced lerping
          if (pinching) {
            if (!pinchStartPosition && handCenter) {
              setPinchStartPosition(handCenter)
              setTargetRotation({ x: 0, y: 0 }) // Reset target rotation on new pinch
              console.log("Pinch started for rotation")
            } else if (pinchStartPosition && handCenter) {
              // Mirror the X movement to match the mirrored video for intuitive rotation
              const deltaX = ((1 - handCenter.x) - (1 - pinchStartPosition.x)) * GESTURE_AREA_MULTIPLIER
              const deltaY = (handCenter.y - pinchStartPosition.y) * GESTURE_AREA_MULTIPLIER
              
              // Update target rotation for smooth interpolation
              const newTargetRotation = { x: deltaY, y: deltaX }
              setTargetRotation(newTargetRotation)
              
              // Smooth lerping towards target
              const newSmoothedRotation = {
                x: smoothedRotation.x + (newTargetRotation.x - smoothedRotation.x) * SMOOTHING_FACTOR,
                y: smoothedRotation.y + (newTargetRotation.y - smoothedRotation.y) * SMOOTHING_FACTOR
              }
              
              setSmoothedRotation(newSmoothedRotation)
              setRotationDelta(newSmoothedRotation)
              
              if (onRotationChange) {
                onRotationChange(newSmoothedRotation.x, newSmoothedRotation.y)
              }
            }

            // Draw pinch indicator with enhanced visuals using mirrored coordinates
            const thumbTip = mirroredLandmarks[4]
            const indexTip = mirroredLandmarks[8]
            
            // Draw connecting line
            ctx.strokeStyle = '#FFD700'
            ctx.lineWidth = 4
            ctx.beginPath()
            ctx.moveTo(thumbTip.x * canvas.width, thumbTip.y * canvas.height)
            ctx.lineTo(indexTip.x * canvas.width, indexTip.y * canvas.height)
            ctx.stroke()
            
            // Draw pinch points
            ctx.fillStyle = '#FFD700'
            ctx.beginPath()
            ctx.arc(thumbTip.x * canvas.width, thumbTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fill()
            ctx.beginPath()
            ctx.arc(indexTip.x * canvas.width, indexTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fill()
            
            // Draw rotation indicator
            ctx.fillStyle = '#FFD700'
            ctx.font = '14px Arial'
            ctx.textAlign = 'center'
            ctx.fillText('🔄 ROTATING', canvas.width / 2, 30)
            ctx.fill()
          } else {
            if (pinchStartPosition) {
              setPinchStartPosition(null)
              setTargetRotation({ x: 0, y: 0 }) // Set target to neutral on pinch release
            }
            
            // Enhanced smooth return to neutral rotation
            const neutralRotation = { x: 0, y: 0 }
            const returnSpeed = SMOOTHING_FACTOR * 1.5 // Slightly faster return to neutral
            const newSmoothedRotation = {
              x: smoothedRotation.x + (neutralRotation.x - smoothedRotation.x) * returnSpeed,
              y: smoothedRotation.y + (neutralRotation.y - smoothedRotation.y) * returnSpeed
            }
            
            setSmoothedRotation(newSmoothedRotation)
            setRotationDelta(newSmoothedRotation)
            
            // Continue updating rotation until very close to neutral
            if (onRotationChange && (Math.abs(newSmoothedRotation.x) > 0.005 || Math.abs(newSmoothedRotation.y) > 0.005)) {
              onRotationChange(newSmoothedRotation.x, newSmoothedRotation.y)
            }
          }

          // Draw hand landmarks with different colors based on gesture (using mirrored coordinates)
          const drawingUtils = new DrawingUtils(ctx)
          let connectionColor = "#00FF00"
          let landmarkColor = "#FF0000"
          
          if (pinching) {
            connectionColor = "#FFD700"
            landmarkColor = "#FFD700"
          } else if (pointing) {
            connectionColor = "#00FF00"
            landmarkColor = "#00FF00"
          }
          
          drawingUtils.drawConnectors(mirroredLandmarks, GestureRecognizer.HAND_CONNECTIONS, {
            color: connectionColor,
            lineWidth: 2
          })
          drawingUtils.drawLandmarks(mirroredLandmarks, {
            color: landmarkColor,
            radius: 3
          })

          // Special highlight for pointing finger using mirrored coordinates
          if (pointing) {
            const indexTip = mirroredLandmarks[8]
            ctx.beginPath()
            ctx.arc(indexTip.x * canvas.width, indexTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fillStyle = '#00FF00'
            ctx.fill()
            ctx.strokeStyle = '#FFFFFF'
            ctx.lineWidth = 2
            ctx.stroke()
            
            // Draw cursor indicator
            ctx.fillStyle = '#00FF00'
            ctx.font = '14px Arial'
            ctx.textAlign = 'center'
            ctx.fillText('👆 CURSOR MODE', canvas.width / 2, canvas.height - 20)
          }
        }

        // Process gestures for cube control (only if not pinching or pointing)
        if (gestureResults.gestures && gestureResults.gestures.length > 0 && !isPinching && !isPointing) {
          const gesture = gestureResults.gestures[0][0]
          const gestureType = gesture.categoryName
          const confidence = gesture.score
          
          // Draw gesture feedback on canvas
          ctx.fillStyle = '#FFFFFF'
          ctx.font = 'bold 16px Arial'
          ctx.textAlign = 'center'
          ctx.strokeStyle = '#000000'
          ctx.lineWidth = 3
          
          let gestureText = ''
          let gestureColor = '#FFFFFF'
          
          if (gestureType === 'Open_Palm' || gestureType === 'Victory' || gestureType === 'ILoveYou') {
            gestureText = '✋ EXPAND'
            gestureColor = '#00FF00'
          } else if (gestureType === 'Closed_Fist' || gestureType === 'Thumb_Up' || gestureType === 'Thumb_Down') {
            gestureText = '✊ CONTRACT'
            gestureColor = '#FF4444'
          }
          
          if (gestureText) {
            ctx.fillStyle = gestureColor
            ctx.strokeText(gestureText, canvas.width / 2, 50)
            ctx.fillText(gestureText, canvas.width / 2, 50)
          }
          
          if (gestureType !== currentGesture && (now - lastGestureTime.current) > 50) {
            setCurrentGesture(gestureType)
            lastGestureTime.current = now
            
            let zoomAction = null
            if (gestureType === 'Open_Palm' || gestureType === 'Victory' || gestureType === 'ILoveYou') {
              zoomAction = 'expand'
            } else if (gestureType === 'Closed_Fist' || gestureType === 'Thumb_Up' || gestureType === 'Thumb_Down') {
              zoomAction = 'contract'
            }
            
            if (zoomAction && onGestureChange) {
              onGestureChange(zoomAction, confidence)
            }
          }
        } else if (!isPinching && !isPointing) {
          if (currentGesture !== null) {
            setCurrentGesture(null)
            if (onGestureChange) {
              onGestureChange(null, 0)
            }
          }
        }

      } catch (error) {
        console.error("Error during master hand detection:", error)
      }
    }
  }, [isInitialized, currentGesture, onGestureChange, onCursorMove, onRotationChange, isPinching, isPointing, pinchStartPosition, smoothedRotation])

  // Run detection loop
  useEffect(() => {
    let animationFrame
    
    const runDetection = () => {
      detectAllHandActivity()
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
  }, [detectAllHandActivity, isInitialized])

  // Hover-to-click timer effect
  useEffect(() => {
    let interval
    if (hoveredElement && hoverStartTime) {
      interval = setInterval(() => {
        const elapsed = Date.now() - hoverStartTime
        const progress = Math.min(elapsed / HOVER_DURATION, 1)
        setHoverProgress(progress)
        
        if (progress >= 1) {
          console.log("Hand cursor auto-clicking element:", hoveredElement)
          const clickEvent = new MouseEvent('click', {
            clientX: cursorPosition.x,
            clientY: cursorPosition.y,
            bubbles: true
          })
          hoveredElement.dispatchEvent(clickEvent)
          
          if (hoveredElement.onclick) {
            hoveredElement.onclick()
          }
          
          setHoveredElement(null)
          setHoverStartTime(null)
          setHoverProgress(0)
        }
      }, 50)
    }
    
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [hoveredElement, hoverStartTime, cursorPosition])

  return (
    <>
      {/* Fixed Camera View - Always in bottom right */}
      <div style={{
        position: 'absolute',
        bottom: 20,
        right: 20,
        zIndex: 100,
        background: 'rgba(0, 0, 0, 0.9)',
        padding: '8px',
        borderRadius: '12px',
        color: 'white',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
        border: '2px solid rgba(255, 215, 0, 0.3)',
        transition: 'all 0.3s ease'
      }}>
        <div style={{ 
          fontSize: '10px', 
          textAlign: 'center', 
          marginBottom: '5px',
          color: '#FFD700'
        }}>
          📹 Live Feed
        </div>
        <div style={{ position: 'relative' }}>
          <video
            ref={videoRef}
            style={{
              width: '220px',
              height: '165px',
              borderRadius: '8px',
              display: 'none'
            }}
            muted
            playsInline
          />
          <canvas
            ref={canvasRef}
            width={220}
            height={165}
            style={{
              borderRadius: '8px',
              border: '2px solid #FFD700'
            }}
          />
        </div>
      </div>

      {/* Master Hand Control Panel - Right Side */}
      {rightPanelVisible ? (
        <div style={{
          position: 'absolute',
          top: 20,
          right: 20,
          zIndex: 100,
          background: 'rgba(0, 0, 0, 0.8)',
          padding: '15px',
          borderRadius: '12px',
          color: 'white',
          width: '260px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
          border: '1px solid rgba(255, 255, 255, 0.1)'
        }}>
          {/* Close button */}
          <button
            onClick={() => onToggleRightPanel(false)}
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
          
          <div style={{ fontSize: '14px' }}>
            <strong>🎮 Master Hand Control</strong>
            <br />
            Status: {isInitialized ? '✅ Ready' : '⏳ Initializing...'}
            <br />
            Gesture: {currentGesture || 'None'}
            <br />
            Pointing: {isPointing ? '🟢 YES' : '🔴 NO'}
            <br />
            Pinching: {isPinching ? '🟡 YES' : '🔴 NO'}
            <br />
            Cursor: X:{cursorPosition.x.toFixed(0)} Y:{cursorPosition.y.toFixed(0)}
            <br />
            Rotation: X:{rotationDelta.x.toFixed(2)} Y:{rotationDelta.y.toFixed(2)}
            <br />
            <small>✋ Palm/Fist = Zoom | 👆 Point = Cursor | 🤏 Pinch = Rotate</small>
            <br />
            <small style={{color: '#9CF'}}>🚀 Extended cursor coverage: 1.5x vertical!</small>
          </div>
        </div>
      ) : (
        /* Reopen button for right panel */
        <button
          onClick={() => onToggleRightPanel(true)}
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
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
          title="Show Hand Control Panel"
        >
          📹
        </button>
      )}

      {/* Virtual Cursor with hover-to-click */}
      {showCursor && (
        <>
          <div
            style={{
              position: 'fixed',
              left: cursorPosition.x - 15,
              top: cursorPosition.y - 15,
              width: '30px',
              height: '30px',
              backgroundColor: 'rgba(0,255,0,0.25)',
              borderRadius: '50%',
              border: '2px solid #00FF00',
              pointerEvents: 'none',
              zIndex: 10000,
              boxShadow: '0 0 15px 5px rgba(0,255,0,0.2)',
              transition: 'all 0.07s ease'
            }}
          />
          
          {hoveredElement && hoverProgress > 0 && (
            <>
              <div
                style={{
                  position: 'fixed',
                  left: cursorPosition.x - 25,
                  top: cursorPosition.y - 25,
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  border: '3px solid rgba(255,255,255,0.3)',
                  borderTop: '3px solid #FFD700',
                  pointerEvents: 'none',
                  zIndex: 10001,
                  transform: `rotate(${hoverProgress * 360}deg)`,
                  transition: 'transform 0.05s linear'
                }}
              />
              <div
                style={{
                  position: 'fixed',
                  left: cursorPosition.x - 20,
                  top: cursorPosition.y + 35,
                  fontSize: '12px',
                  color: '#FFD700',
                  fontWeight: 'bold',
                  pointerEvents: 'none',
                  zIndex: 10001,
                  textShadow: '1px 1px 2px rgba(0,0,0,0.8)'
                }}
              >
                {Math.round(hoverProgress * 100)}%
              </div>
            </>
          )}

          {/* Extended Coverage Area Indicators */}
          {showCursor && (
            <>
              {/* Bottom area coverage indicator */}
              <div
                style={{
                  position: 'fixed',
                  bottom: '10px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  padding: '5px 10px',
                  background: 'rgba(0,255,0,0.1)',
                  border: '1px solid rgba(0,255,0,0.3)',
                  borderRadius: '15px',
                  color: '#00FF00',
                  fontSize: '12px',
                  pointerEvents: 'none',
                  zIndex: 9999,
                  fontWeight: 'bold'
                }}
              >
                🚀 Extended Bottom Coverage Active
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}

export default MasterHandControl
