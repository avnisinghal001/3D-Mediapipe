import React, { useRef, useEffect, useState, useCallback } from 'react'
import { GestureRecognizer, HandLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision'

const UnifiedHandTracking = ({ onGestureChange, onCursorMove }) => {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const gestureRecognizerRef = useRef(null)
  const handLandmarkerRef = useRef(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [currentGesture, setCurrentGesture] = useState(null)
  const [isPointing, setIsPointing] = useState(false)
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 })
  const [showCursor, setShowCursor] = useState(false)
  const lastGestureTime = useRef(0)
  const lastHoveredElement = useRef(null)
  
  // Hover-to-click functionality
  const [hoverStartTime, setHoverStartTime] = useState(null)
  const [hoveredElement, setHoveredElement] = useState(null)
  const [hoverProgress, setHoverProgress] = useState(0)
  const HOVER_DURATION = 5000 // 5 seconds

  // Initialize MediaPipe
  useEffect(() => {
    const initializeMediaPipe = async () => {
      try {
        console.log("Initializing Unified Hand Tracking...")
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
        console.log("Unified Hand Tracking initialized successfully!")
      } catch (error) {
        console.error("Error initializing Unified Hand Tracking:", error)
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
          console.log("Unified Hand Tracking initialized with CPU!")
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

  // Check if hand is pointing (index finger extended, others closed)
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

  // Convert hand coordinates to screen coordinates
  const handToScreenCoordinates = (landmark) => {
    const screenWidth = window.innerWidth
    const screenHeight = window.innerHeight
    const x = (1 - landmark.x) * screenWidth
    const y = landmark.y * screenHeight
    return { x, y }
  }

  // Unified detection function
  const detectHandActivity = useCallback(() => {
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

        // Process gestures for cube control
        if (gestureResults.gestures && gestureResults.gestures.length > 0) {
          const gesture = gestureResults.gestures[0][0]
          const gestureType = gesture.categoryName
          const confidence = gesture.score
          
          console.log(`Detected gesture: ${gestureType} with confidence: ${confidence.toFixed(2)}`)
          
          if (gestureType !== currentGesture && (now - lastGestureTime.current) > 50) {
            setCurrentGesture(gestureType)
            lastGestureTime.current = now
            
            let zoomAction = null
            if (gestureType === 'Open_Palm' || gestureType === 'Victory' || gestureType === 'ILoveYou') {
              zoomAction = 'expand'
              console.log("Triggering expand action")
            } else if (gestureType === 'Closed_Fist' || gestureType === 'Thumb_Up' || gestureType === 'Thumb_Down') {
              zoomAction = 'contract'
              console.log("Triggering contract action")
            }
            
            if (zoomAction && onGestureChange) {
              console.log(`Calling onGestureChange with: ${zoomAction}, confidence: ${confidence}`)
              onGestureChange(zoomAction, confidence)
            }
          }
        } else {
          if (currentGesture !== null) {
            console.log("No gesture detected, clearing current gesture")
            setCurrentGesture(null)
            if (onGestureChange) {
              onGestureChange(null, 0)
            }
          }
        }

        // Process landmarks for cursor control
        if (landmarkResults.landmarks && landmarkResults.landmarks.length > 0) {
          const landmarks = landmarkResults.landmarks[0]
          const pointing = isPointingGesture(landmarks)
          setIsPointing(pointing)
          
          if (pointing) {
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
                
                // Hover-to-click logic
                const isClickable = el.tagName === 'BUTTON' || 
                                  el.tagName === 'A' || 
                                  el.onclick || 
                                  el.role === 'button' ||
                                  el.style.cursor === 'pointer' ||
                                  window.getComputedStyle(el).cursor === 'pointer'
                
                console.log(`Element at cursor: ${el.tagName}, clickable: ${isClickable}, text: ${el.textContent}`)
                
                if (isClickable) {
                  console.log(`Starting hover timer for clickable element: ${el.textContent}`)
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
            
            // Draw pointing finger highlight
            ctx.beginPath()
            ctx.arc((1 - indexTip.x) * canvas.width, indexTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fillStyle = '#00FF00'
            ctx.fill()
            ctx.strokeStyle = '#FFFFFF'
            ctx.lineWidth = 2
            ctx.stroke()
          } else {
            setShowCursor(false)
            document.body.style.cursor = ''
            lastHoveredElement.current = null
            setHoveredElement(null)
            setHoverStartTime(null)
            setHoverProgress(0)
          }

          // Draw all hand landmarks
          const drawingUtils = new DrawingUtils(ctx)
          drawingUtils.drawConnectors(landmarks, GestureRecognizer.HAND_CONNECTIONS, {
            color: "#00FF00",
            lineWidth: 2
          })
          drawingUtils.drawLandmarks(landmarks, {
            color: pointing ? "#00FF00" : "#FF0000",
            radius: 3
          })
        } else {
          setIsPointing(false)
          setShowCursor(false)
          document.body.style.cursor = ''
          lastHoveredElement.current = null
          setHoveredElement(null)
          setHoverStartTime(null)
          setHoverProgress(0)
        }
      } catch (error) {
        console.error("Error during unified hand detection:", error)
      }
    }
  }, [isInitialized, currentGesture, onGestureChange, onCursorMove])

  // Run detection loop
  useEffect(() => {
    let animationFrame
    
    const runDetection = () => {
      detectHandActivity()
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
  }, [detectHandActivity, isInitialized])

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
          console.log("Element tag:", hoveredElement.tagName)
          console.log("Element text:", hoveredElement.textContent)
          console.log("Element onclick:", hoveredElement.onclick)
          
          const clickEvent = new MouseEvent('click', {
            clientX: cursorPosition.x,
            clientY: cursorPosition.y,
            bubbles: true
          })
          hoveredElement.dispatchEvent(clickEvent)
          
          // Also try direct onclick if available
          if (hoveredElement.onclick) {
            console.log("Calling onclick directly")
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
      {/* Unified Hand Tracking Display */}
      <div style={{
        position: 'absolute',
        top: 20,
        right: 20,
        zIndex: 100,
        background: 'rgba(0, 0, 0, 0.8)',
        padding: '10px',
        borderRadius: '8px',
        color: 'white'
      }}>
        <div style={{ marginBottom: '10px', fontSize: '14px' }}>
          <strong>Hand Tracking</strong>
          <br />
          Status: {isInitialized ? 'Ready' : 'Initializing...'}
          <br />
          Gesture: {currentGesture || 'None'}
          <br />
          Pointing: {isPointing ? 'Yes' : 'No'}
          <br />
          <small>✋ Palm/Fist = Zoom | 👆 Point = Cursor</small>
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
        </>
      )}
    </>
  )
}

export default UnifiedHandTracking
