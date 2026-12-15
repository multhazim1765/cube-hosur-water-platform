# Attendance face detector

Model: Google MediaPipe BlazeFace short-range, float16, version 1.

Source: https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite

SHA-256: `b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f`

Documentation and upstream terms: https://developers.google.com/edge/mediapipe/solutions/vision/face_detector

The WASM runtime is copied from the pinned `@mediapipe/tasks-vision` package by
`scripts/prepare-face-assets.mjs` during install and before dev/build. Both the
runtime and model are served locally; attendance photos are not sent to Google.
