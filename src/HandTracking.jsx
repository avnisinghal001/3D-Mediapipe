import React, { useRef, useEffect, useState, useCallback } from 'react'
import { GestureRecognizer, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision'

const HandTracking = ({ onGestureChange }) => {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const gestureRecognizerRef = useRef(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [currentGesture, setCurrentGesture] = useState(null)
  const lastGestureTime = useRef(0)

  // Initialize MediaPipe
  useEffect(() => {
    const initializeMediaPipe = async () => {
      try {
        console.log("Initializing MediaPipe...")
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
        )
        
        console.log("Vision tasks loaded, creating gesture recognizer...")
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

        gestureRecognizerRef.current = gestureRecognizer
        setIsInitialized(true)
        console.log("MediaPipe gesture recognizer initialized successfully!")
      } catch (error) {
        console.error("Error initializing MediaPipe:", error)
        // Try to fallback to CPU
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
          gestureRecognizerRef.current = gestureRecognizer
          setIsInitialized(true)
          console.log("MediaPipe initialized with CPU delegate!")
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

  // Detect hand gesture
  const detectGesture = useCallback(() => {
    if (!gestureRecognizerRef.current || !videoRef.current || !isInitialized) {
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current
    
    if (video.readyState >= 2) {
      const now = performance.now()
      
      try {
        const results = gestureRecognizerRef.current.recognizeForVideo(video, now)
        
        // Clear canvas
        const ctx = canvas.getContext('2d')
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.save()
        ctx.scale(-1, 1)
        ctx.translate(-canvas.width, 0)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        ctx.restore()

        if (results.gestures && results.gestures.length > 0) {
          const gesture = results.gestures[0][0]
          const gestureType = gesture.categoryName
          const confidence = gesture.score
          
          console.log(`Detected gesture: ${gestureType} with confidence: ${confidence.toFixed(2)}`)
          
          // Only update if gesture changed and enough time has passed
          if (gestureType !== currentGesture && (now - lastGestureTime.current) > 50) { // Reduced debounce
            setCurrentGesture(gestureType)
            lastGestureTime.current = now
            
            // Map gestures to zoom actions - be more flexible with gesture names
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

          // Draw hand landmarks
          if (results.landmarks && results.landmarks.length > 0) {
            const drawingUtils = new DrawingUtils(ctx)
            for (const landmarks of results.landmarks) {
              drawingUtils.drawConnectors(landmarks, GestureRecognizer.HAND_CONNECTIONS, {
                color: "#00FF00",
                lineWidth: 2
              })
              drawingUtils.drawLandmarks(landmarks, {
                color: "#FF0000",
                radius: 3
              })
            }
          }
        } else {
          // No gesture detected
          if (currentGesture !== null) {
            console.log("No gesture detected, clearing current gesture")
            setCurrentGesture(null)
            if (onGestureChange) {
              onGestureChange(null, 0)
            }
          }
        }
      } catch (error) {
        console.error("Error during gesture recognition:", error)
      }
    }
  }, [isInitialized, currentGesture, onGestureChange])

  // Run detection loop
  useEffect(() => {
    let animationFrame
    
    const runDetection = () => {
      detectGesture()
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
  }, [detectGesture, isInitialized])

  return (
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
        <small>✋ Open Palm = Expand | ✊ Fist = Contract</small>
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
  )
}

export default HandTracking
