Pod::Spec.new do |s|
  s.name           = 'LidarDepth'
  s.version        = '1.0.0'
  s.summary        = 'LiDAR depth capture for nail measurement'
  s.description    = 'LiDAR depth capture for nail measurement'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'ARKit', 'CoreImage'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
