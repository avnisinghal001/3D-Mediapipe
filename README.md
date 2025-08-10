# React Three.js Interactive Cube with Hand Tracking

A React application featuring an interactive 3D cube with different colored faces, built with Three.js and React Three Fiber. Now enhanced with MediaPipe hand gesture recognition for intuitive cube control.

## Features

- **3D Rotating Cube**: Automatically rotating cube with 6 different colored faces
- **Hand Gesture Control**: 
  - ✋ Open palm: Expands the cube
  - ✊ Closed fist: Contracts the cube
  - Real-time hand tracking with visual feedback
- **Mouse Controls**: 
  - Left click + drag: Rotate the view
  - Right click + drag: Pan the camera
  - Scroll wheel: Zoom in/out
- **Keyboard Controls**:
  - Arrow keys: Move camera position
  - `+` / `-` keys: Zoom in/out
- **Interactive Elements**: Hover effects on the cube

## Hand Gesture Features

- **Real-time Detection**: Uses Google's MediaPipe for accurate hand gesture recognition
- **Smooth Scaling**: Gesture-controlled cube expansion and contraction with smooth animations
- **Visual Feedback**: Live camera feed with hand landmark visualization
- **Gesture Status**: Real-time display of detected gestures and zoom level

## Face Colors

- **Red**: Right face
- **Green**: Left face  
- **Blue**: Top face
- **Yellow**: Bottom face
- **Magenta**: Front face
- **Cyan**: Back face

## Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

### Running the Application

```bash
npm run dev
```

The application will start on `http://localhost:5173`

## Technologies Used

- **React**: UI framework
- **Three.js**: 3D graphics library
- **React Three Fiber**: React renderer for Three.js
- **React Three Drei**: Useful helpers for React Three Fiber
- **Vite**: Build tool and dev server

## Project Structure

```
src/
├── App.jsx          # Main application component
├── Cube.jsx         # 3D cube component
├── App.css          # Application styles
├── index.css        # Global styles
└── main.jsx         # Application entry point
```

## Build

```bash
npm run build
```

## Development

The project uses Vite for fast development and hot module replacement. All changes are reflected instantly in the browser.+ Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
