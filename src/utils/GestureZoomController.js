// Utility class for smoothing gesture-based zoom values
export class GestureZoomController {
  constructor(options = {}) {
    this.smoothingFactor = options.smoothingFactor || 0.1
    this.expandRate = options.expandRate || 0.02
    this.contractRate = options.contractRate || 0.02
    this.maxExpansion = options.maxExpansion || 1.5
    this.maxContraction = options.maxContraction || -0.5
    this.currentZoom = 0
    this.targetZoom = 0
    this.isActive = false
    this.lastGestureTime = 0
    this.gestureDebounceTime = options.debounceTime || 100
  }

  updateGesture(action, confidence = 1, timestamp = Date.now()) {
    // Debounce gesture changes
    if (timestamp - this.lastGestureTime < this.gestureDebounceTime) {
      return this.currentZoom
    }

    this.lastGestureTime = timestamp

    if (action === 'expand') {
      this.targetZoom = Math.min(this.currentZoom + this.expandRate * confidence, this.maxExpansion)
      this.isActive = true
    } else if (action === 'contract') {
      this.targetZoom = Math.max(this.currentZoom - this.contractRate * confidence, this.maxContraction)
      this.isActive = true
    } else if (action === null) {
      // No gesture detected - maintain current zoom
      this.isActive = false
    }

    return this.getCurrentZoom()
  }

  getCurrentZoom() {
    // Smooth interpolation towards target
    if (this.isActive) {
      this.currentZoom += (this.targetZoom - this.currentZoom) * this.smoothingFactor
    }
    return this.currentZoom
  }

  reset() {
    this.currentZoom = 0
    this.targetZoom = 0
    this.isActive = false
  }
}
