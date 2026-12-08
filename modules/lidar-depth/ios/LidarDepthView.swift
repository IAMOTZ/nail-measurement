import ARKit
import CoreImage
import ExpoModulesCore

/// Live AR camera preview with LiDAR scene depth enabled.
class LidarDepthView: ExpoView, ARSessionDelegate {
  static weak var current: LidarDepthView?

  let onDistanceChange = EventDispatcher()

  private let sceneView = ARSCNView()
  private let ciContext = CIContext()
  private var lastEmit: TimeInterval = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    sceneView.automaticallyUpdatesLighting = false
    sceneView.session.delegate = self
    addSubview(sceneView)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    sceneView.frame = bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      startSession()
    } else {
      sceneView.session.pause()
      if LidarDepthView.current === self { LidarDepthView.current = nil }
    }
  }

  private func startSession() {
    LidarDepthView.current = self
    guard ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth) else { return }
    let config = ARWorldTrackingConfiguration()
    config.frameSemantics = [.sceneDepth, .smoothedSceneDepth]
    sceneView.session.run(config, options: [.resetTracking, .removeExistingAnchors])
  }

  // MARK: - Live distance readout (distance to whatever is at screen centre)

  func session(_ session: ARSession, didUpdate frame: ARFrame) {
    guard frame.timestamp - lastEmit > 0.2,
          let depth = (frame.smoothedSceneDepth ?? frame.sceneDepth)?.depthMap else { return }
    lastEmit = frame.timestamp
    CVPixelBufferLockBaseAddress(depth, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(depth, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(depth) else { return }
    let w = CVPixelBufferGetWidth(depth)
    let h = CVPixelBufferGetHeight(depth)
    let row = base.advanced(by: (h / 2) * CVPixelBufferGetBytesPerRow(depth))
    let metres = row.assumingMemoryBound(to: Float32.self)[w / 2]
    let tracking: String
    switch frame.camera.trackingState {
    case .normal: tracking = "normal"
    case .notAvailable: tracking = "notAvailable"
    case .limited: tracking = "limited"
    }
    onDistanceChange([
      "distanceMm": metres.isFinite ? Double(metres) * 1000 : -1,
      "tracking": tracking,
    ])
  }

  // MARK: - Capture

  func capture(promise: Promise) {
    guard let frame = sceneView.session.currentFrame else {
      promise.reject("E_NO_FRAME", "The camera is not ready yet.")
      return
    }
    guard let sceneDepth = frame.smoothedSceneDepth ?? frame.sceneDepth else {
      promise.reject("E_NO_DEPTH", "No LiDAR depth available for this frame. Hold steady and try again.")
      return
    }

    let image = frame.capturedImage
    let sensorW = CVPixelBufferGetWidth(image)
    let sensorH = CVPixelBufferGetHeight(image)

    // Sensor images are landscape; rotate 90° clockwise for portrait display.
    let portrait = CIImage(cvPixelBuffer: image).oriented(.right)
    guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB),
          let jpeg = ciContext.jpegRepresentation(
            of: portrait,
            colorSpace: colorSpace,
            options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.92]
          ) else {
      promise.reject("E_ENCODE", "Could not encode the photo.")
      return
    }
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent("nail-depth-\(UUID().uuidString).jpg")
    do {
      try jpeg.write(to: url)
    } catch {
      promise.reject("E_WRITE", "Could not save the photo: \(error.localizedDescription)")
      return
    }

    let depthMap = sceneDepth.depthMap
    let depthW = CVPixelBufferGetWidth(depthMap)
    let depthH = CVPixelBufferGetHeight(depthMap)
    let depthBytes = LidarDepthView.copyRows(depthMap, bytesPerPixel: 4)
    let confBytes = sceneDepth.confidenceMap.map { LidarDepthView.copyRows($0, bytesPerPixel: 1) }
      ?? Data(repeating: 2, count: depthW * depthH)

    // Intrinsics are for the sensor-orientation image (column-major simd matrix).
    let K = frame.camera.intrinsics
    promise.resolve([
      "uri": url.absoluteString,
      "width": sensorH,
      "height": sensorW,
      "sensorWidth": sensorW,
      "sensorHeight": sensorH,
      "fx": Double(K[0][0]),
      "fy": Double(K[1][1]),
      "cx": Double(K[2][0]),
      "cy": Double(K[2][1]),
      "depthWidth": depthW,
      "depthHeight": depthH,
      "depth": depthBytes.base64EncodedString(),
      "confidence": confBytes.base64EncodedString(),
    ] as [String: Any])
  }

  /// Copies a pixel buffer's rows without the per-row padding.
  private static func copyRows(_ buffer: CVPixelBuffer, bytesPerPixel: Int) -> Data {
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    let w = CVPixelBufferGetWidth(buffer)
    let h = CVPixelBufferGetHeight(buffer)
    let stride = CVPixelBufferGetBytesPerRow(buffer)
    var data = Data(capacity: w * h * bytesPerPixel)
    guard let base = CVPixelBufferGetBaseAddress(buffer) else { return data }
    for y in 0..<h {
      data.append(base.advanced(by: y * stride).assumingMemoryBound(to: UInt8.self), count: w * bytesPerPixel)
    }
    return data
  }
}
