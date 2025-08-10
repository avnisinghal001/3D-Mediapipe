import React, { useRef, useEffect, useState, useCallback } from 'react'
import { GestureRecognizer, HandLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision'

const MasterHandControl = ({ onGestureChange, onCursorMove, onRotationChange }) => {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const gestureRecognizerRef = useRef(null)
  const handLandmarkerRef = useRef(null)
  const [isInitialized, setIsInitialized] = useState(false)
  
  // Gesture recognition states
  const [currentGesture, setCurrentGesture] = useState(null)
  const lastGestureTime = useRef(0)
  
  // Cursor control states
  const [isPointing, setIsPointing] = useState(false)
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 })
  const [showCursor, setShowCursor] = useState(false)
  const lastHoveredElement = useRef(null)
  
  // Hover-to-click functionality
  const [hoverStartTime, setHoverStartTime] = useState(null)
  const [hoveredElement, setHoveredElement] = useState(null)
  const [hoverProgress, setHoverProgress] = useState(0)
  const HOVER_DURATION = 5000
  
  // Pinch rotation states
  const [isPinching, setIsPinching] = useState(false)
  const [pinchStartPosition, setPinchStartPosition] = useState(null)
  const [rotationDelta, setRotationDelta] = useState({ x: 0, y: 0 })
  const [smoothedRotation, setSmoothedRotation] = useState({ x: 0, y: 0 })
  
  // Smoothing parameters
  const SMOOTHING_FACTOR = 0.3 // Smoother interpolation for fluid rotation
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

    // Enhanced mapping with extended coverage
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
        
        // Clear canvas and draw video
        const ctx = canvas.getContext('2d')
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.save()
        ctx.scale(-1, 1)
        ctx.translate(-canvas.width, 0)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        ctx.restore()

        if (landmarkResults.landmarks && landmarkResults.landmarks.length > 0) {
          const landmarks = landmarkResults.landmarks[0]
          
          // Check different gestures
          const pointing = isPointingGesture(landmarks)
          const pinching = isPinchGesture(landmarks)
          const handCenter = getHandCenterPosition(landmarks)
          
          setIsPointing(pointing)
          setIsPinching(pinching)

          // Handle cursor control (pointing)
          if (pointing && !pinching) {
            const indexTip = landmarks[8]
            const screenPos = handToScreenCoordinates(indexTip)
            
            setCursorPosition(screenPos)
            setShowCursor(true)
            
            if (onCursorMove) {
              onCursorMove(screenPos.x, screenPos.y)
            }
            
            // System cursor emulation
            document.body.style.cursor = 'none'
            const el = document.elementFromPoint(screenPos.x, screenPos.y)
            if (el) {
              const mouseMoveEvent = new MouseEvent('mousemove', {
                clientX: screenPos.x,
                clientY: screenPos.y,
                bubbles: true
              })
              el.dispatchEvent(mouseMoveEvent)
              
              if (lastHoveredElement.current !== el) {
                if (lastHoveredElement.current) {
                  const mouseOutEvent = new MouseEvent('mouseout', {
                    clientX: screenPos.x,
                    clientY: screenPos.y,
                    bubbles: true
                  })
                  lastHoveredElement.current.dispatchEvent(mouseOutEvent)
                }
                const mouseOverEvent = new MouseEvent('mouseover', {
                  clientX: screenPos.x,
                  clientY: screenPos.y,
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

          // Handle pinch rotation
          if (pinching) {
            if (!pinchStartPosition && handCenter) {
              setPinchStartPosition(handCenter)
              console.log("Pinch started for rotation")
            } else if (pinchStartPosition && handCenter) {
              const deltaX = (handCenter.x - pinchStartPosition.x) * GESTURE_AREA_MULTIPLIER
              const deltaY = (handCenter.y - pinchStartPosition.y) * GESTURE_AREA_MULTIPLIER
              
              const targetRotation = { x: deltaY, y: deltaX }
              const newSmoothedRotation = {
                x: smoothedRotation.x + (targetRotation.x - smoothedRotation.x) * SMOOTHING_FACTOR,
                y: smoothedRotation.y + (targetRotation.y - smoothedRotation.y) * SMOOTHING_FACTOR
              }
              
              setSmoothedRotation(newSmoothedRotation)
              setRotationDelta(newSmoothedRotation)
              
              if (onRotationChange) {
                onRotationChange(newSmoothedRotation.x, newSmoothedRotation.y)
              }
            }

            // Draw pinch indicator
            const thumbTip = landmarks[4]
            const indexTip = landmarks[8]
            ctx.strokeStyle = '#FFD700'
            ctx.lineWidth = 4
            ctx.beginPath()
            ctx.moveTo((1 - thumbTip.x) * canvas.width, thumbTip.y * canvas.height)
            ctx.lineTo((1 - indexTip.x) * canvas.width, indexTip.y * canvas.height)
            ctx.stroke()
            
            ctx.fillStyle = '#FFD700'
            ctx.beginPath()
            ctx.arc((1 - thumbTip.x) * canvas.width, thumbTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fill()
            ctx.beginPath()
            ctx.arc((1 - indexTip.x) * canvas.width, indexTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fill()
          } else {
            if (pinchStartPosition) {
              setPinchStartPosition(null)
            }
            
            // Smooth return to neutral rotation
            const neutralRotation = { x: 0, y: 0 }
            const newSmoothedRotation = {
              x: smoothedRotation.x + (neutralRotation.x - smoothedRotation.x) * (SMOOTHING_FACTOR * 2),
              y: smoothedRotation.y + (neutralRotation.y - smoothedRotation.y) * (SMOOTHING_FACTOR * 2)
            }
            
            setSmoothedRotation(newSmoothedRotation)
            setRotationDelta(newSmoothedRotation)
            
            if (onRotationChange && (Math.abs(newSmoothedRotation.x) > 0.01 || Math.abs(newSmoothedRotation.y) > 0.01)) {
              onRotationChange(newSmoothedRotation.x, newSmoothedRotation.y)
            }
          }

          // Draw hand landmarks with different colors based on gesture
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
          
          drawingUtils.drawConnectors(landmarks, GestureRecognizer.HAND_CONNECTIONS, {
            color: connectionColor,
            lineWidth: 2
          })
          drawingUtils.drawLandmarks(landmarks, {
            color: landmarkColor,
            radius: 3
          })

          // Special highlight for pointing finger
          if (pointing) {
            const indexTip = landmarks[8]
            ctx.beginPath()
            ctx.arc((1 - indexTip.x) * canvas.width, indexTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fillStyle = '#00FF00'
            ctx.fill()
            ctx.strokeStyle = '#FFFFFF'
            ctx.lineWidth = 2
            ctx.stroke()
          }
        }

        // Process gestures for cube control (only if not pinching or pointing)
        if (gestureResults.gestures && gestureResults.gestures.length > 0 && !isPinching && !isPointing) {
          const gesture = gestureResults.gestures[0][0]
          const gestureType = gesture.categoryName
          const confidence = gesture.score
          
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
      {/* Master Hand Control Display */}
      <div style={{
        position: 'absolute',
        top: 20,
        right: 20,
        zIndex: 100,
        background: 'rgba(0, 0, 0, 0.8)',
        padding: '10px',
        borderRadius: '8px',
        color: 'white',
        width: '240px'
      }}>
        <div style={{ marginBottom: '10px', fontSize: '14px' }}>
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
        
        <div style={{ position: 'relative' }}>
          <video
            ref={videoRef}
            style={{
              width: '220px',
              height: '165px',
              borderRadius: '4px',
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
              borderRadius: '4px',
              border: '2px solid #333'
            }}
          />
        </div>
      </div>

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
