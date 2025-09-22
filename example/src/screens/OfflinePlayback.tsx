import { useFocusEffect } from '@react-navigation/native';
import {
  OfflineContentManager,
  OfflineContentOptions,
  OfflineDownloadRequest,
  OfflineState,
  PlayerView,
  SourceConfig,
  SourceType,
  usePlayer,
} from 'bitmovin-player-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import OfflineManagementView from '../components/OfflineManagementView';
import { useTVGestures } from '../hooks';
import { useAuth } from '../hooks/useAuth';

export async function requestNotificationPermissionAsync() {
  if (Platform.OS === 'android') {
    // Importing expo-notifications only on Android to avoid crash on tvOS simulator.
    const Notifications = require('expo-notifications');
    const settings = await Notifications.getPermissionsAsync();
    if (settings.status !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      return status === 'granted';
    }
    return true;
  }
  return true;
}

function prettyPrint(header: string, obj: any) {
  console.log(header, JSON.stringify(obj, null, 2));
}

const Action = ({
  onPress,
  text,
}: {
  onPress?: () => void;
  text: string | number;
}) => {
  return (
    <TouchableOpacity
      style={styles.action}
      onPress={onPress}
      disabled={onPress === undefined}
    >
      <Text style={styles.actionText}>{text}</Text>
    </TouchableOpacity>
  );
};

const initialDownloadRequest: OfflineDownloadRequest = {
  minimumBitrate: 800000,
};

// Demo content configuration - Using our platform's DRM-protected content for testing
const STABLE_CONTENT_IDENTIFIER = '65e6f8ada8ba665a5dae3ea8'; // Unique identifier for offline content management
const CONTENT_ID = '1709635769419'; // Content ID used for Pallycon token generation
const sourceConfig: SourceConfig = {
  url: `https://tagmango.com/assets/${CONTENT_ID}/master.mpd`, // DASH manifest URL for DRM content
  type: SourceType.DASH,
  title: 'Android DRM Video',
  poster: 'https://tagmango.com/assets/3-1bff828eff149a51c448b8a9d7eea35a.png',
  // DRM configuration will be added dynamically after authentication
};

export default function OfflinePlayback() {
  useTVGestures();
  const [offlineContentManager, setOfflineContentManager] =
    useState<OfflineContentManager>();
  const [downloadState, setDownloadState] = useState<OfflineState>();
  const [offlineOptions, setOfflineOptions] = useState<OfflineContentOptions>();
  const [progress, setProgress] = useState<number>(0);
  const [downloadRequest, setDownloadRequest] =
    useState<OfflineDownloadRequest>(initialDownloadRequest);
  const [usedStorage, setUsedStorage] = useState<number>(0);
  const [isLoadedSourceOffline, setIsLoadedSourceOffline] =
    useState<boolean>(false);
  const [pallyconToken, setPallyconToken] = useState<string>(''); // Stores the Pallycon DRM token

  // Use authentication hook for managing login and DRM token fetching
  const {
    isLoading: isAuthenticating,
    error: authError,
    login,
    isAuthenticated,
    fetchPallyconToken,
  } = useAuth();
  const stateLabel = useMemo(() => {
    offlineContentManager?.usedStorage().then((usedStorageInBytes) => {
      setUsedStorage(usedStorageInBytes / 1024 / 1024);
    });
    switch (downloadState) {
      case OfflineState.Downloading:
        return `Downloading: ${progress.toFixed(2)}%`;
      case OfflineState.Downloaded:
        return 'Downloaded';
      case OfflineState.NotDownloaded:
        return 'Not Downloaded';
      case OfflineState.Suspended:
        return `Suspended: ${progress.toFixed(2)}%`;
      default:
        return 'Unknown state';
    }
  }, [downloadState, progress, offlineContentManager]);

  const onEvent = useCallback((event: any) => {
    prettyPrint(`EVENT`, event);
  }, []);

  const player = usePlayer({
    remoteControlConfig: {
      isCastEnabled: false,
    },
  });

  // Authentication effect
  useEffect(() => {
    if (!isAuthenticated && !isAuthenticating && !authError) {
      login().catch(console.error);
    }
  }, [isAuthenticated, isAuthenticating, authError, login]);

  useFocusEffect(
    useCallback(() => {
      requestNotificationPermissionAsync();
    }, [])
  );

  useFocusEffect(useCallback(() => () => player.destroy(), [player]));

  // Fetch Pallycon DRM token once authenticated
  // This token is persistent and works for both online and offline playback
  useEffect(() => {
    if (isAuthenticated) {
      fetchPallyconToken(CONTENT_ID, 'Widevine').then((result) => {
        console.log('Pallycon Token:', result);
        setPallyconToken(result);
      });
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated && pallyconToken.length > 0) {
        // Configure DRM settings with the fetched Pallycon token
        // This configuration is used for both online streaming and offline downloads
        sourceConfig.drmConfig = {
          widevine: {
            licenseUrl:
              'https://license-global.pallycon.com/ri/licenseManager.do',
            preferredSecurityLevel: 'L3', // L3 = software level DRM protection
            shouldKeepDrmSessionsAlive: true,
            httpHeaders: {
              'pallycon-customdata-v2': pallyconToken, // The persistent DRM token
              'Content-Type': 'application/octet-stream',
            },
          },
        };

        player.load(sourceConfig);

        const newOfflineContentManager = new OfflineContentManager({
          identifier: STABLE_CONTENT_IDENTIFIER,
          sourceConfig: sourceConfig,
        });

        const removeOfflineContentManagerListener =
          newOfflineContentManager.addListener({
            onCompleted: (e) => {
              onEvent(e);
              setDownloadState(e.state);
              setOfflineOptions(e.options);
            },
            onError: (e) => {
              onEvent(e);
              setDownloadState(e.state);
            },
            onProgress: (e) => {
              onEvent(e);
              setDownloadState(e.state);
              setProgress(e.progress);
            },
            onDrmLicenseUpdated: onEvent,
            onOptionsAvailable: (e) => {
              onEvent(e);
              setDownloadState(e.state);
              setOfflineOptions(e.options);
            },
            onResumed: (e) => {
              onEvent(e);
              setDownloadState(e.state);
            },
            onSuspended: (e) => {
              onEvent(e);
              setDownloadState(e.state);
            },
            onCanceled: (e) => {
              onEvent(e);
              setDownloadState(e.state);
            },
          });

        newOfflineContentManager
          .initialize()
          .then(() => {
            setOfflineContentManager(newOfflineContentManager);
            newOfflineContentManager.state().then((state) => {
              setDownloadState(state);
            });
            newOfflineContentManager.getOptions().catch(console.error);
          })
          .catch(console.error);

        return () => {
          setPallyconToken('');
          removeOfflineContentManagerListener();
          newOfflineContentManager.destroy();
          setOfflineContentManager(undefined);
        };
      }
    }, [onEvent, player, isAuthenticated, pallyconToken])
  );

  // Show loading screen during authentication
  if (isAuthenticating) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>
          Logging in with demo credentials...
        </Text>
      </View>
    );
  }

  // Show error screen if authentication failed
  if (authError) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Authentication Failed</Text>
        <Text style={styles.errorMessage}>{authError}</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => login().catch(console.error)}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (pallyconToken.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>
          Trying to fetch the Pallycon Token...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <PlayerView player={player} style={styles.player} />
      <Text style={styles.loadedState}>
        Currently loaded:{' '}
        {isLoadedSourceOffline ? 'offline content' : 'online content'}
      </Text>
      <View style={styles.actionsContainer}>
        {isLoadedSourceOffline && (
          <Action
            text={'Load online content'}
            onPress={() => {
              player.load(sourceConfig);
              setIsLoadedSourceOffline(false);
            }}
          />
        )}
        {downloadState === OfflineState.Downloaded &&
          !isLoadedSourceOffline && (
            <Action
              text={'Load offline content'}
              onPress={() => {
                // IMPORTANT: In our implementation, offline content is played in a separate screen
                // This is different from the Bitmovin example where offline content is played
                // in the same screen. We use a separate "Offline Viewer" screen because:
                // 1. Users need to access offline content when they're completely offline
                // 2. We can't navigate to this download screen when offline
                // 3. Separation of concerns: download management vs. offline playback
                console.log(
                  'Please use Offline Viewer to play the offline content, this is as per our implementation'
                );
                Alert.alert(
                  'Please use Offline Viewer to play the offline content, this is as per our implementation'
                );
                // Original Bitmovin example code (commented out):
                // if (offlineContentManager != null) {
                //   onEvent('Loading the offline video');
                //   player.loadOfflineContent(offlineContentManager);
                //   setIsLoadedSourceOffline(true);
                // }
              }}
            />
          )}
        {downloadState === OfflineState.NotDownloaded && (
          <Action
            text={'Download'}
            onPress={() => {
              if (downloadRequest) {
                offlineContentManager
                  ?.download(downloadRequest)
                  .catch(console.error);
                setDownloadRequest(initialDownloadRequest);
              }
            }}
          />
        )}
        {downloadState === OfflineState.Downloaded && (
          <Action
            text={'Delete all'}
            onPress={() => {
              offlineContentManager?.deleteAll().then(() => {
                setDownloadState(OfflineState.NotDownloaded);
                offlineContentManager.getOptions().catch(console.error);
                player.load(sourceConfig);
                setIsLoadedSourceOffline(false);
              });
            }}
          />
        )}
        {(downloadState === OfflineState.Downloading ||
          downloadState === OfflineState.Suspended) && (
          <Action
            text={'Cancel download'}
            onPress={offlineContentManager?.cancelDownload}
          />
        )}
        {downloadState === OfflineState.Downloading && (
          <Action
            text={'Suspend download'}
            onPress={offlineContentManager?.suspend}
          />
        )}
        {downloadState === OfflineState.Suspended && (
          <Action
            text={'Resume download'}
            onPress={offlineContentManager?.resume}
          />
        )}
        <Action text={`State: ${stateLabel}`} />
        {downloadState !== OfflineState.NotDownloaded && (
          <Action text={`Used storage: ${usedStorage.toFixed(2)} MB`} />
        )}
      </View>
      <ScrollView style={styles.offlineOptionsContainer}>
        {downloadState === OfflineState.NotDownloaded && (
          <OfflineManagementView
            offlineOptions={offlineOptions}
            downloadRequest={downloadRequest}
            setDownloadRequest={setDownloadRequest}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'black',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'black',
    padding: 20,
  },
  loadingText: {
    color: 'white',
    fontSize: 18,
    marginTop: 20,
    textAlign: 'center',
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'black',
    padding: 20,
  },
  errorText: {
    color: 'red',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  errorMessage: {
    color: 'white',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  player: {
    flex: 1,
    maxHeight: '30%',
  },
  actionsContainer: {
    flex: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: 'white',
    alignSelf: 'stretch',
    borderBottomColor: 'black',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  action: {
    minWidth: 120,
    flex: 1,
    padding: 12,
    alignItems: 'center',
    borderRightColor: 'black',
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionText: {
    color: 'black',
  },
  offlineOptionsContainer: {
    flex: 1,
    backgroundColor: 'white',
    alignSelf: 'stretch',
    width: '100%',
  },
  loadedState: {
    flex: 0,
    fontSize: 16,
    backgroundColor: 'white',
    alignSelf: 'stretch',
    justifyContent: 'center',
    padding: 12,
    textAlign: 'center',
  },
});
