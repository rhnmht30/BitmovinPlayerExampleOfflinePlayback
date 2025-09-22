import { useFocusEffect } from '@react-navigation/native';
import {
  OfflineContentManager,
  OfflineState,
  PlayerView,
  SourceConfig,
  SourceType,
  usePlayer,
} from 'bitmovin-player-react-native';
import React, { useCallback, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTVGestures } from '../hooks';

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

const STABLE_CONTENT_IDENTIFIER = '65e6f8ada8ba665a5dae3ea8';
const CONTENT_ID = '1709635769419';
const sourceConfig: SourceConfig = {
  url: `https://tagmango.com/assets/${CONTENT_ID}/master.mpd`,
  type: SourceType.DASH,
  title: 'Android DRM Video',
  poster: 'https://tagmango.com/assets/3-1bff828eff149a51c448b8a9d7eea35a.png',
};

export default function OfflineViewer() {
  useTVGestures();
  const [offlineContentManager, setOfflineContentManager] =
    useState<OfflineContentManager>();
  const [downloadState, setDownloadState] = useState<OfflineState>();

  const onEvent = useCallback((event: any) => {
    prettyPrint(`EVENT`, event);
  }, []);

  const player = usePlayer({
    remoteControlConfig: {
      isCastEnabled: false,
    },
  });

  useFocusEffect(
    useCallback(() => {
      requestNotificationPermissionAsync();
    }, [])
  );

  useFocusEffect(useCallback(() => () => player.destroy(), [player]));

  useFocusEffect(
    useCallback(() => {
      sourceConfig.drmConfig = {
        widevine: {
          licenseUrl:
            'https://license-global.pallycon.com/ri/licenseManager.do',
          preferredSecurityLevel: 'L3', // L3 = software level Drm protection.
          shouldKeepDrmSessionsAlive: true,
        },
      };

      const newOfflineContentManager = new OfflineContentManager({
        identifier: STABLE_CONTENT_IDENTIFIER,
        sourceConfig: sourceConfig,
      });

      const removeOfflineContentManagerListener =
        newOfflineContentManager.addListener({
          onCompleted: (e) => {
            onEvent(e);
            setDownloadState(e.state);
          },
          onError: (e) => {
            onEvent(e);
            setDownloadState(e.state);
          },
          onProgress: (e) => {
            onEvent(e);
            setDownloadState(e.state);
          },
          onDrmLicenseUpdated: onEvent,
          onOptionsAvailable: (e) => {
            onEvent(e);
            setDownloadState(e.state);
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
        removeOfflineContentManagerListener();
        newOfflineContentManager.destroy();
        setOfflineContentManager(undefined);
      };
    }, [onEvent, player])
  );

  return (
    <View style={styles.container}>
      <PlayerView player={player} style={styles.player} />
      <Text style={styles.loadedState}>
        Video offline status: {downloadState}
      </Text>
      <View style={styles.actionsContainer}>
        {downloadState === OfflineState.Downloaded &&
          offlineContentManager !== null && (
            <Action
              text={'Load offline content'}
              onPress={() => {
                if (offlineContentManager != null) {
                  onEvent('Loading the offline video');
                  player.loadOfflineContent(offlineContentManager);
                }
              }}
            />
          )}
      </View>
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
