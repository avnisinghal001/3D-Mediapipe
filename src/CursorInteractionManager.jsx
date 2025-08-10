import React, { useRef, useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

const CursorInteractionManager = ({ cursorX, cursorY, onCubeHover }) => {
  const { camera, gl, scene } = useThree()
  const raycaster = useRef(new THREE.Raycaster())
  const mouse = useRef(new THREE.Vector2())

  useEffect(() => {
    if (cursorX !== undefined && cursorY !== undefined) {
      // Convert screen coordinates to normalized device coordinates (-1 to +1)
      mouse.current.x = (cursorX / window.innerWidth) * 2 - 1
      mouse.current.y = -(cursorY / window.innerHeight) * 2 + 1

      // Update raycaster
      raycaster.current.setFromCamera(mouse.current, camera)

      // Find intersections with objects in the scene
      const intersects = raycaster.current.intersectObjects(scene.children, true)
      
      // Check if cursor is hovering over the cube
      const cubeIntersection = intersects.find(intersect => 
        intersect.object.geometry && intersect.object.geometry.type === 'BoxGeometry'
      )

      if (cubeIntersection && onCubeHover) {
        onCubeHover(true, cubeIntersection.point)
      } else if (onCubeHover) {
        onCubeHover(false, null)
      }
    }
  }, [cursorX, cursorY, camera, scene, onCubeHover])

  return null // This component doesn't render anything
}

export default CursorInteractionManager
