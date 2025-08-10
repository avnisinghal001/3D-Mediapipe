import React, { useState } from 'react'

const TestControls = ({ onGestureChange }) => {
  const [isExpanding, setIsExpanding] = useState(false)
  const [isContracting, setIsContracting] = useState(false)

  const handleExpand = () => {
    setIsExpanding(true)
    console.log("Manual expand test triggered")
    if (onGestureChange) {
      onGestureChange('expand', 1.0)
    }
    setTimeout(() => {
      setIsExpanding(false)
    }, 500) // Shorter duration
  }

  const handleContract = () => {
    setIsContracting(true)
    console.log("Manual contract test triggered")
    if (onGestureChange) {
      onGestureChange('contract', 1.0)
    }
    setTimeout(() => {
      setIsContracting(false)
    }, 500) // Shorter duration
  }

  const handleReset = () => {
    console.log("Manual reset triggered")
    if (onGestureChange) {
      onGestureChange('reset', 0)
    }
  }

  return (
    <div style={{
      position: 'absolute',
      top: 20,
      left: 420, // Position to the right of the instructions overlay
      zIndex: 100,
      background: 'rgba(0, 0, 0, 0.8)',
      padding: '15px',
      borderRadius: '8px',
      color: 'white'
    }}>
      <h4 style={{ margin: '0 0 10px 0' }}>Manual Test Controls:</h4>
      <button 
        onClick={handleExpand}
        disabled={isExpanding}
        style={{
          padding: '10px 15px',
          margin: '5px',
          backgroundColor: isExpanding ? '#4CAF50' : '#2196F3',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: isExpanding ? 'not-allowed' : 'pointer'
        }}
      >
        {isExpanding ? '🔄 Expanding...' : '✋ Test Expand'}
      </button>
      <button 
        onClick={handleContract}
        disabled={isContracting}
        style={{
          padding: '10px 15px',
          margin: '5px',
          backgroundColor: isContracting ? '#FF9800' : '#f44336',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: isContracting ? 'not-allowed' : 'pointer'
        }}
      >
        {isContracting ? '🔄 Contracting...' : '✊ Test Contract'}
      </button>
      <button 
        onClick={handleReset}
        style={{
          padding: '10px 15px',
          margin: '5px',
          backgroundColor: '#9E9E9E',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: 'pointer'
        }}
      >
        🔄 Reset Size
      </button>
    </div>
  )
}

export default TestControls
