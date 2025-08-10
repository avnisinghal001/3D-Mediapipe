import React, { useRef, useEffect, useState, useCallback } from 'react'
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

const HandCursor = ({ onCursorMove, onCursorClick }) => {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const handLandmarkerRef = useRef(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 })
  const [isPointing, setIsPointing] = useState(false)
  const [showCursor, setShowCursor] = useState(false)
  // Track last hovered element for pointer events
  const lastHoveredElement = useRef(null)

  // Hover-to-click functionality
  const [hoverStartTime, setHoverStartTime] = useState(null)
  const [hoveredElement, setHoveredElement] = useState(null)
  const [hoverProgress, setHoverProgress] = useState(0)
  const HOVER_DURATION = 1500 // 1.5 seconds

  // Initialize MediaPipe Hand Landmarker
  useEffect(() => {
    const initializeHandLandmarker = async () => {
      try {
        console.log("Initializing Hand Cursor tracking...")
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
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        })

        handLandmarkerRef.current = handLandmarker
        setIsInitialized(true)
        console.log("Hand Cursor tracking initialized successfully!")
      } catch (error) {
        console.error("Error initializing Hand Cursor:", error)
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
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
          })
          handLandmarkerRef.current = handLandmarker
          setIsInitialized(true)
          console.log("Hand Cursor initialized with CPU!")
        } catch (cpuError) {
          console.error("Failed to initialize Hand Cursor with CPU:", cpuError)
        }
      }
    }

    initializeHandLandmarker()
  }, [])

  // Setup camera for cursor tracking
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
        console.error("Error accessing camera for cursor:", error)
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

  // Enhanced pointing detection - more forgiving for extended coverage
  const isPointingGesture = (landmarks) => {
    if (!landmarks || landmarks.length < 21) return false

    // Hand landmark indices
    const thumbTip = 4, thumbMcp = 2
    const indexTip = 8, indexPip = 6, indexMcp = 5
    const middleTip = 12, middlePip = 10
    const ringTip = 16, ringPip = 14
    const pinkyTip = 20, pinkyPip = 18

    // More forgiving index finger extension check
    const indexExtended = landmarks[indexTip].y < landmarks[indexPip].y - 0.02 // Slight tolerance

    // More lenient finger bending checks for better coverage
    const middleBent = landmarks[middleTip].y > landmarks[middlePip].y - 0.01
    const ringBent = landmarks[ringTip].y > landmarks[ringPip].y - 0.01
    const pinkyBent = landmarks[pinkyTip].y > landmarks[pinkyPip].y - 0.01

    // Allow for any thumb position - don't restrict thumb
    return indexExtended && middleBent && ringBent && pinkyBent
  }

  // Enhanced hand-to-screen mapping with extended coverage area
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

  // Detect hand cursor position and dispatch pointer events
  const detectHandCursor = useCallback(() => {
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
          // Check if pointing gesture
          const pointing = isPointingGesture(landmarks)
          setIsPointing(pointing)
          if (pointing) {
            // Use index finger tip for cursor position
            const indexTip = landmarks[8]
            const screenPos = handToScreenCoordinates(indexTip)
            setCursorPosition(screenPos)
            setShowCursor(true)
            if (onCursorMove) {
              onCursorMove(screenPos.x, screenPos.y)
            }
            // Draw index finger highlight
            ctx.beginPath()
            ctx.arc((1 - indexTip.x) * canvas.width, indexTip.y * canvas.height, 8, 0, 2 * Math.PI)
            ctx.fillStyle = '#00FF00'
            ctx.fill()
            ctx.strokeStyle = '#FFFFFF'
            ctx.lineWidth = 2
            ctx.stroke()

            // --- System cursor emulation ---
            // Hide system cursor
            document.body.style.cursor = 'none'
            // Dispatch pointer events
            const el = document.elementFromPoint(screenPos.x, screenPos.y)
            if (el) {
              // Mouse move
              const mouseMoveEvent = new MouseEvent('mousemove', {
                clientX: screenPos.x,
                clientY: screenPos.y,
                bubbles: true
              })
              el.dispatchEvent(mouseMoveEvent)
              // Mouse over/out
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

                // --- Hover-to-click logic ---
                // Check if element is clickable (button, link, etc.)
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
            // Reset hover-to-click state
            setHoveredElement(null)
            setHoverStartTime(null)
            setHoverProgress(0)
          }
          // Draw hand landmarks
          if (pointing) {
            for (let i = 0; i < landmarks.length; i++) {
              const landmark = landmarks[i]
              ctx.beginPath()
              ctx.arc((1 - landmark.x) * canvas.width, landmark.y * canvas.height, 2, 0, 2 * Math.PI)
              ctx.fillStyle = i === 8 ? '#00FF00' : '#FF0000'
              ctx.fill()
            }
          }
        } else {
          setIsPointing(false)
          setShowCursor(false)
          document.body.style.cursor = ''
          lastHoveredElement.current = null
          // Reset hover-to-click state
          setHoveredElement(null)
          setHoverStartTime(null)
          setHoverProgress(0)
        }
      } catch (error) {
        console.error("Error during hand cursor detection:", error)
      }
    }
  }, [isInitialized, onCursorMove])

  // Run detection loop
  useEffect(() => {
    let animationFrame

    const runDetection = () => {
      detectHandCursor()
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
  }, [detectHandCursor, isInitialized])

  // Hover-to-click timer effect
  useEffect(() => {
    let interval
    if (hoveredElement && hoverStartTime) {
      interval = setInterval(() => {
        const elapsed = Date.now() - hoverStartTime
        const progress = Math.min(elapsed / HOVER_DURATION, 1)
        setHoverProgress(progress)

        if (progress >= 1) {
          // Execute click
          console.log("Hand cursor auto-clicking element:", hoveredElement)
          const clickEvent = new MouseEvent('click', {
            clientX: cursorPosition.x,
            clientY: cursorPosition.y,
            bubbles: true
          })
          hoveredElement.dispatchEvent(clickEvent)

          // Reset state
          setHoveredElement(null)
          setHoverStartTime(null)
          setHoverProgress(0)
        }
      }, 50) // Update every 50ms for smooth animation
    }

    return () => {
      if (interval) clearInterval(interval)
    }
  }, [hoveredElement, hoverStartTime, cursorPosition])

  return (
    <>
      {/* Hand Cursor Tracking Display */}
      <div style={{
        position: 'absolute',
        top: 20,
        right: 240, // Position next to existing hand tracking
        zIndex: 100,
        background: 'rgba(0, 0, 0, 0.8)',
        padding: '10px',
        borderRadius: '8px',
        color: 'white'
      }}>
        <div style={{ marginBottom: '10px', fontSize: '14px' }}>
          <strong>🖱️ Enhanced Hand Cursor</strong>
          <br />
          Status: {isInitialized ? 'Ready' : 'Initializing...'}
          <br />
          Pointing: {isPointing ? 'Yes' : 'No'}
          <br />
          Position: X:{cursorPosition.x.toFixed(0)} Y:{cursorPosition.y.toFixed(0)}
          <br />
          Screen: {window.innerWidth}x{window.innerHeight}
          <br />
          <small>👆 Point index finger - Extended area coverage!</small>
          <br />
          <small style={{color: '#9CF'}}>✨ 1.5x vertical & 1.2x horizontal range</small>
        </div>

        <div style={{ position: 'relative' }}>
          <video
            ref={videoRef}
            style={{
              width: '200px',
              height: '150px',
              borderRadius: '4px',
              display: 'none' // Hide the raw video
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

      {/* Virtual Cursor - full screen, smaller size */}
      {showCursor && (
        <>
          {/* Main cursor */}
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

          {/* Loading ring for hover-to-click */}
          {hoveredElement && hoverProgress > 0 && (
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
          )}

          {/* Progress text */}
          {hoveredElement && hoverProgress > 0 && (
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
                ✨ Extended Bottom Coverage Active
              </div>

              {/* Corner coverage indicators */}
              <div
                style={{
                  position: 'fixed',
                  bottom: '20px',
                  right: '20px',
                  width: '20px',
                  height: '20px',
                  border: '2px solid rgba(0,255,0,0.5)',
                  borderRadius: '50%',
                  pointerEvents: 'none',
                  zIndex: 9999,
                  background: 'rgba(0,255,0,0.1)'
                }}
              />
              <div
                style={{
                  position: 'fixed',
                  bottom: '20px',
                  left: '20px',
                  width: '20px',
                  height: '20px',
                  border: '2px solid rgba(0,255,0,0.5)',
                  borderRadius: '50%',
                  pointerEvents: 'none',
                  zIndex: 9999,
                  background: 'rgba(0,255,0,0.1)'
                }}
              />
            </>
          )}
        </>
      )}
    </>
  )
}

export default HandCursor