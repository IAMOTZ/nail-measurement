import ARKit
import ExpoModulesCore

public class LidarDepthModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LidarDepth")

    /// True on devices with a LiDAR scanner (iPhone 12 Pro and later Pro models, iPad Pro 2020+).
    Function("isSupported") { () -> Bool in
      ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth)
    }

    /// Captures the current frame of the mounted LidarDepthView: a portrait JPEG
    /// plus the depth map, confidence map and camera intrinsics.
    AsyncFunction("captureAsync") { (promise: Promise) in
      guard let view = LidarDepthView.current else {
        promise.reject("E_NO_VIEW", "The LiDAR camera view is not mounted.")
        return
      }
      view.capture(promise: promise)
    }.runOnQueue(.main)

    View(LidarDepthView.self) {
      Events("onDistanceChange")
    }
  }
}
