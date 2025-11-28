import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform,
  PermissionsAndroid,
  Dimensions,
  PanResponder,
  Animated,
} from 'react-native';
import React, {useEffect, useRef, useState} from 'react';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
} from 'react-native-vision-camera';
import Entypo from 'react-native-vector-icons/Entypo';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {CameraRoll} from '@react-native-camera-roll/camera-roll';
import AntDesign from 'react-native-vector-icons/AntDesign';
const {width: SCREEN_WIDTH, height: SCREEN_HEIGHT} = Dimensions.get('window');

const App = () => {
  const camera = useRef(null);
  const [switchCameraValue, setSwitchCameraValue] = useState('front');
  const [flash, setFlash] = useState('off');
  const [showBorder, setShowBorder] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const device = useCameraDevice(switchCameraValue);
  const format = useCameraFormat(device, [{photoHdr: true}, {videoHdr: true}]);
  const supportsFlash = device?.hasFlash ?? false;
  const [showVideoIcon, setShowVideoIcon] = useState(false);
  const [showPauseIcon, setShowPauseIcon] = useState(false);
  const [showCancelIcon, setShowCancelIcon] = useState(false);
  const [showResumeIcon, setShowResumeIcon] = useState(false);
  const [recordingStartedSuccess, setShowRecordingStartedSuccess] =
    useState(false);
  const [timer, setTimer] = useState(0);
  const [intervalId, setIntervalId] = useState(null);
  const [zoom, setZoom] = useState(0); // Zoom value from 0 to 1
  const sliderRef = useRef(null);
  const sliderTrackWidth = SCREEN_WIDTH * 0.7;
  const [isScanning, setIsScanning] = useState(false);
  const scanRotationAnim = useRef(new Animated.Value(0)).current;
  const scanTimeoutRef = useRef(null);

  useEffect(() => {
    async function getPermission() {
      // Camera permission
      const cameraPermission = await Camera.requestCameraPermission();
      console.log(`Camera permission status: ${cameraPermission}`);
      if (cameraPermission === 'denied') await Linking.openSettings();

      // Request photo library permission for iOS
      if (Platform.OS === 'ios') {
        const photoLibraryPermission =
          await Camera.requestPhotoLibraryPermission();
        console.log(
          `Photo library permission status: ${photoLibraryPermission}`,
        );
        if (photoLibraryPermission === 'denied') await Linking.openSettings();
      } else {
        // For Android, request storage permission
        try {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
            {
              title: 'Storage Permission',
              message: 'App needs access to your storage to save photos',
              buttonNeutral: 'Ask Me Later',
              buttonNegative: 'Cancel',
              buttonPositive: 'OK',
            },
          );
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
            console.log('Storage permission denied');
          }
        } catch (err) {
          console.warn(err);
        }
      }
    }
    getPermission();
  }, []);

  // Cleanup scanning animation on unmount
  useEffect(() => {
    return () => {
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
      }
      scanRotationAnim.stopAnimation();
    };
  }, []);

  // Get device zoom range
  const minZoom = device?.minZoom ?? 0;
  const maxZoom = device?.maxZoom ?? 1;
  const zoomRange = maxZoom - minZoom;

  // PanResponder for slider drag
  const sliderStartX = useRef(0);
  const sliderWidth = useRef(sliderTrackWidth);
  const initialZoom = useRef(0);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        initialZoom.current = zoom;
        if (sliderRef.current) {
          sliderRef.current.measure((x, y, width, height, pageX, pageY) => {
            sliderStartX.current = pageX;
            sliderWidth.current = width;
          });
        }
      },
      onPanResponderMove: (evt, gestureState) => {
        const touchX = evt.nativeEvent.pageX;
        const relativeX = touchX - sliderStartX.current;
        const clampedX = Math.max(0, Math.min(sliderWidth.current, relativeX));
        const newZoom = clampedX / sliderWidth.current; // 0 to 1
        setZoom(newZoom);
      },
      onPanResponderRelease: () => {
        // Handle touch end - zoom value is already set
      },
    }),
  ).current;

  // Calculate zoom value for camera (convert from 0-1 to device zoom range)
  const cameraZoom = minZoom + zoom * zoomRange;

  if (device == null) return <View style={styles.loadingContainer} />;

  const capturePhoto = async () => {
    if (camera.current !== null) {
      try {
        const photo = await camera.current.takePhoto({
          flash: switchCameraValue === 'back' ? flash : 'off',
        });

        // For iOS, we need to ensure the file URL is in the correct format
        const photoPath =
          Platform.OS === 'ios'
            ? photo.path.replace('file://', '')
            : photo.path;

        try {
          await CameraRoll.save(`file://${photoPath}`, {
            type: 'photo',
            album: 'MyAppPhotos',
          });
          console.log('Photo saved successfully!');
          setShowBorder(true);
          setTimeout(() => setShowBorder(false), 1000);
        } catch (saveError) {
          console.log('Failed to save photo:', saveError);
          setSaveError('Failed to save photo. Please check permissions.');
          setTimeout(() => setSaveError(null), 3000);
        }
      } catch (error) {
        console.error('Failed to take photo:', error);
        setSaveError('Failed to capture photo. Please try again.');
        setTimeout(() => setSaveError(null), 3000);
      }
    }
  };

  // Start scanning animation and capture photo after 5 seconds
  const startScanningAndCapture = () => {
    if (isScanning) return; // Prevent multiple scans
    
    setIsScanning(true);
    
    // Start continuous rotation animation for 5 seconds
    scanRotationAnim.setValue(0);
    
    // Create a smooth continuous rotation (2.5 rotations in 5 seconds)
    Animated.timing(scanRotationAnim, {
      toValue: 2.5, // 2.5 full rotations = 900 degrees
      duration: 5000, // 5 seconds
      useNativeDriver: true,
    }).start();

    // Capture photo after 5 seconds
    scanTimeoutRef.current = setTimeout(() => {
      scanRotationAnim.stopAnimation();
      setIsScanning(false);
      scanRotationAnim.setValue(0);
      capturePhoto();
    }, 5000);
  };

  const onFlashPressed = () => {
    setFlash(prev => (prev === 'off' ? 'on' : 'off'));
  };

  // Start Recording Video
  const videoRecord = () => {
    console.log('Video Recording Started.....');
    setShowPauseIcon(true);
    setShowCancelIcon(true);
    setShowRecordingStartedSuccess(true);
    startCounter();
    camera.current.startRecording({
      onRecordingFinished: video => {
        const path = video.path;
        CameraRoll.save(`file://${path}`, {
          type: 'video',
        });
      },
      onRecordingError: error => console.error(error),
    });
  };

  const stopRecording = () => {
    camera.current.stopRecording();
    setShowPauseIcon(false);
    setShowCancelIcon(false);
    setShowResumeIcon(false);
    setShowRecordingStartedSuccess(!recordingStartedSuccess);
    resetCounter();
  };

  const pauseRecording = () => {
    setShowResumeIcon(!showResumeIcon);
    camera.current.pauseRecording();
    stopCounter();
  };
  const resumeRecording = () => {
    setShowResumeIcon(!showResumeIcon);
    camera.current.resumeRecording();
    startCounter();
  };

  const startCounter = () => {
    const id = setInterval(() => {
      setTimer(prevTimer => prevTimer + 1);
    }, 1000);
    setIntervalId(id);
  };

  const stopCounter = () => {
    clearInterval(intervalId);
    setIntervalId(null);
  };

  const resetCounter = () => {
    setTimer(0);
    stopCounter();
  };

  const formatTime = timer => {
    const getSeconds = `0${timer % 60}`.slice(-2);
    const minutes = `${Math.floor(timer / 60)}`;
    const getMinutes = `0${minutes % 60}`.slice(-2);
    const getHours = `0${Math.floor(timer / 3600)}`.slice(-2);

    return `${getHours}:${getMinutes}:${getSeconds}`;
  };

  const CIRCLE_RADIUS = 140;
  const CONTAINER_SIZE = 280;
  const CONTAINER_CENTER = CONTAINER_SIZE / 2; // 140
  const DASHED_CIRCLE_SIZE = 300;
  const DASHED_CIRCLE_CENTER = DASHED_CIRCLE_SIZE / 2; // 150

  // Create dashed circle border using multiple arc segments
  const renderDashedCircle = () => {
    const numDashes = 32;
    const dashAngle = (2 * Math.PI) / numDashes;
    const radius = CIRCLE_RADIUS;
    const dashLength = 12;
    
    return Array.from({length: numDashes}).map((_, index) => {
      // Skip every other dash for gap effect
      if (index % 2 === 0) {
        const angle = index * dashAngle - Math.PI / 2; // Start from top
        // Position relative to dashed circle container center (150, 150)
        const startX = DASHED_CIRCLE_CENTER + radius * Math.cos(angle);
        const startY = DASHED_CIRCLE_CENTER + radius * Math.sin(angle);
        
        return (
          <View
            key={index}
            style={[
              styles.dashSegment,
              {
                left: startX - 1,
                top: startY - dashLength / 2,
                transform: [{rotate: `${angle + Math.PI / 2}rad`}],
              },
            ]}
          />
        );
      }
      return null;
    });
  };

  return (
    <View style={styles.main}>
      {/* Dark background with grid pattern */}
      <View style={styles.backgroundContainer}>
        {Array.from({length: Math.ceil(SCREEN_HEIGHT / 40)}).map((_, i) => (
          <View key={`h-${i}`} style={[styles.gridLine, styles.gridLineHorizontal, {top: i * 40}]} />
        ))}
        {Array.from({length: Math.ceil(SCREEN_WIDTH / 40)}).map((_, i) => (
          <View key={`v-${i}`} style={[styles.gridLine, styles.gridLineVertical, {left: i * 40}]} />
        ))}
      </View>

      {/* Title Section */}
      <View style={styles.titleContainer}>
        <Text style={styles.title}>Face Screen Lock</Text>
        <Text style={styles.subtitle}>Secure apps using Face scren lock</Text>
      </View>

      {/* Camera Container with Circular Mask */}
      <View style={styles.cameraContainer}>
        <View style={styles.circularMask}>
          <Camera
            ref={camera}
            style={styles.camera}
            device={device}
            isActive={true}
            photo={true}
            video={true}
            videoStabilizationMode="cinematic"
            videoHdr={format.supportsVideoHdr}
            photoHdr={format.supportsPhotoHdr}
            flash={supportsFlash ? flash : 'off'}
            photoQualityBalance="quality"
            zoom={cameraZoom}
          />
        </View>

        {/* Dashed Circular Border with Scanning Animation */}
        <View style={styles.dashedCircleWrapper}>
          <Animated.View
            style={[
              styles.dashedCircleContainer,
              {
                transform: [
                  {
                    rotate: scanRotationAnim.interpolate({
                      inputRange: [0, 2.5],
                      outputRange: ['0deg', '900deg'],
                    }),
                  },
                ],
              },
            ]}>
            {renderDashedCircle()}
          </Animated.View>
        </View>

        {/* L-shaped Corner Brackets */}
        {/* Top Left */}
        <View style={[styles.cornerBracket, styles.topLeft]}>
          <View style={[styles.bracketLine, styles.bracketHorizontal]} />
          <View style={[styles.bracketLine, styles.bracketVertical]} />
        </View>
        {/* Top Right */}
        <View style={[styles.cornerBracket, styles.topRight]}>
          <View style={[styles.bracketLine, styles.bracketHorizontal, styles.bracketRight]} />
          <View style={[styles.bracketLine, styles.bracketVertical, styles.bracketRight]} />
        </View>
        {/* Bottom Left */}
        <View style={[styles.cornerBracket, styles.bottomLeft]}>
          <View style={[styles.bracketLine, styles.bracketHorizontal, styles.bracketBottom]} />
          <View style={[styles.bracketLine, styles.bracketVertical]} />
        </View>
        {/* Bottom Right */}
        <View style={[styles.cornerBracket, styles.bottomRight]}>
          <View style={[styles.bracketLine, styles.bracketHorizontal, styles.bracketBottom, styles.bracketRight]} />
          <View style={[styles.bracketLine, styles.bracketVertical, styles.bracketRight]} />
        </View>
      </View>

      {/* Slider/Progress Bar */}
      <View style={styles.sliderContainer}>
        <View
          ref={sliderRef}
          style={styles.sliderTrack}
          {...panResponder.panHandlers}
          onLayout={(event) => {
            sliderWidth.current = event.nativeEvent.layout.width;
          }}>
          <View style={[styles.sliderFill, {width: `${zoom * 100}%`}]} />
          <View
            style={[
              styles.sliderHandle,
              {
                left: `${zoom * 100}%`,
                marginLeft: -10, // Center the handle
              },
            ]}
          />
        </View>
      </View>

      {/* Face Lock Text */}
      <Text style={styles.faceLockText}>Face Lock</Text>

      {/* Get Started Button */}
      <TouchableOpacity
        style={[
          styles.getStartedButton,
          isScanning && styles.getStartedButtonDisabled,
        ]}
        onPress={startScanningAndCapture}
        disabled={isScanning}>
        <Text style={styles.getStartedText}>
          {isScanning ? 'Scanning...' : 'Get Started'}
        </Text>
      </TouchableOpacity>

      {/* Terms Disclaimer */}
      <Text style={styles.termsText}>
        By signing up you agree to the Terms of use, privacy
      </Text>

      {/* Hidden controls for camera functionality */}
      <View style={styles.hiddenControls}>
        <TouchableOpacity
          style={styles.hiddenButton}
          onPress={() =>
            setSwitchCameraValue(prev => (prev === 'back' ? 'front' : 'back'))
          }>
          <Ionicons name="camera-reverse-outline" size={24} color={'transparent'} />
        </TouchableOpacity>
        {switchCameraValue === 'back' && (
          <TouchableOpacity style={styles.hiddenButton} onPress={onFlashPressed}>
            <Ionicons
              name={flash === 'on' ? 'flash' : 'flash-off'}
              size={24}
              color={'transparent'}
            />
          </TouchableOpacity>
        )}
      </View>

      {saveError && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{saveError}</Text>
        </View>
      )}
    </View>
  );
};

export default App;

/*
 * Color Palette Used in Design:
 * - Background Dark: #0a0a0a (Main dark background)
 * - Grid Lines: #1a1a1a (Subtle grid pattern)
 * - Neon Cyan/Blue: #00FFFF (Primary accent color for borders, buttons, UI elements)
 * - White Text: #FFFFFF (All text elements)
 * - Slider Track: #2a2a2a (Dark grey for slider background)
 * - Error Background: rgba(255, 0, 0, 0.8) (Red with transparency for error messages)
 */

const styles = StyleSheet.create({
  main: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  // Background with grid pattern
  backgroundContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0a0a0a',
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: '#1a1a1a',
  },
  gridLineHorizontal: {
    width: '100%',
    height: 1,
  },
  gridLineVertical: {
    width: 1,
    height: '100%',
  },
  // Title Section
  titleContainer: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif-medium',
  },
  subtitle: {
    fontSize: 14,
    color: '#FFFFFF',
    opacity: 0.8,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
  },
  // Camera Container
  cameraContainer: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.25,
    left: SCREEN_WIDTH / 2 - 140,
    width: 280,
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circularMask: {
    width: 280,
    height: 280,
    borderRadius: 140,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  camera: {
    width: '100%',
    height: '100%',
  },
  // Dashed Circle Border Wrapper - matches camera container size
  dashedCircleWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 280,
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Dashed Circle Border Container - centered for rotation
  dashedCircleContainer: {
    width: 300,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashSegment: {
    position: 'absolute',
    width: 2,
    height: 12,
    backgroundColor: '#00FFFF',
  },
  // Corner Brackets - positioned outside the circular camera view
  cornerBracket: {
    position: 'absolute',
    width: 30,
    height: 30,
  },
  topLeft: {
    top: -20, // Outside the circle, above the container
    left: -20, // Outside the circle, to the left of container
  },
  topRight: {
    top: -20, // Outside the circle, above the container
    right: -20, // Outside the circle, to the right of container
  },
  bottomLeft: {
    bottom: -20, // Outside the circle, below the container
    left: -20, // Outside the circle, to the left of container
  },
  bottomRight: {
    bottom: -20, // Outside the circle, below the container
    right: -20, // Outside the circle, to the right of container
  },
  bracketLine: {
    position: 'absolute',
    backgroundColor: '#00FFFF',
  },
  bracketHorizontal: {
    width: 20,
    height: 3,
    top: 0,
    left: 0,
  },
  bracketVertical: {
    width: 3,
    height: 20,
    top: 0,
    left: 0,
  },
  bracketRight: {
    right: 0,
    left: 'auto',
  },
  bracketBottom: {
    bottom: 0,
    top: 'auto',
  },
  // Slider
  sliderContainer: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.65,
    width: SCREEN_WIDTH * 0.7,
    alignSelf: 'center',
    alignItems: 'center',
  },
  sliderTrack: {
    width: '100%',
    height: 4,
    backgroundColor: '#2a2a2a',
    borderRadius: 2,
    position: 'relative',
    paddingVertical: 12, // Increase touch area
    marginVertical: -10, // Compensate for padding visually
  },
  sliderFill: {
    position: 'absolute',
    height: 4,
    backgroundColor: '#00FFFF',
    borderRadius: 2,
    top: 10, // Align with track
  },
  sliderHandle: {
    position: 'absolute',
    top: 2, // Center vertically on track
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#00FFFF',
    borderWidth: 2,
    borderColor: '#0a0a0a',
    zIndex: 10,
  },
  // Face Lock Text
  faceLockText: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.7,
    alignSelf: 'center',
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 20,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif-medium',
  },
  // Get Started Button
  getStartedButton: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.8,
    alignSelf: 'center',
    backgroundColor: '#00FFFF',
    paddingVertical: 16,
    paddingHorizontal: 60,
    borderRadius: 30,
    minWidth: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  getStartedButtonDisabled: {
    backgroundColor: '#00AAAA',
    opacity: 0.7,
  },
  getStartedText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif-medium',
  },
  // Terms Text
  termsText: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.7,
    textAlign: 'center',
    paddingHorizontal: 40,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
  },
  // Hidden Controls (for camera functionality)
  hiddenControls: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    opacity: 0,
  },
  hiddenButton: {
    width: 1,
    height: 1,
  },
  // Error Container
  errorContainer: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 0, 0, 0.8)',
    padding: 12,
    borderRadius: 8,
    zIndex: 1000,
  },
  errorText: {
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
  },
});
