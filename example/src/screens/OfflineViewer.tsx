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

const Action = ({
  onPress,
  text,
}: {
  onPress?: () => void;
  text: string | number;
}) => (
  <TouchableOpacity
    style={styles.action}
    onPress={onPress}
    disabled={onPress === undefined}
  >
    <Text style={styles.actionText}>{text}</Text>
  </TouchableOpacity>
);

const STABLE_CONTENT_IDENTIFIER = '65e6f8ada8ba665a5dae3ea8';
const CONTENT_ID = '1709635769419';

const sourceConfig: SourceConfig = {
  url: `https://tagmango.com/assets/${CONTENT_ID}/master.mpd`,
  type: SourceType.DASH,
  title: 'Android DRM Video',
  poster: 'https://tagmango.com/assets/3-1bff828eff149a51c448b8a9d7eea35a.png',
  drmConfig: {
    widevine: {
      licenseUrl: 'https://license-global.pallycon.com/ri/licenseManager.do',
      preferredSecurityLevel: 'L3', // must match the level used at download
      shouldKeepDrmSessionsAlive: true,
    },
  },
};

export default function OfflineViewer() {
  useTVGestures();
  const [downloadState, setDownloadState] = useState<OfflineState>();

  const player = usePlayer({
    remoteControlConfig: {
      isCastEnabled: false,
    },
  });

  // Create OfflineContentManager instance
  const [offlineContentManager] = useState(
    new OfflineContentManager({
      identifier: STABLE_CONTENT_IDENTIFIER,
      sourceConfig: sourceConfig,
    })
  );

  useFocusEffect(
    useCallback(() => {
      requestNotificationPermissionAsync();
    }, [])
  );

  useFocusEffect(
    useCallback(() => {
      // Cleanup
      return () => player.destroy();
    }, [player])
  );

  // Query the current offline state when the screen mounts
  useFocusEffect(
    useCallback(() => {
      offlineContentManager.state().then(setDownloadState).catch(console.error);
    }, [offlineContentManager])
  );

  return (
    <View style={styles.container}>
      <PlayerView player={player} style={styles.player} />
      <Text style={styles.loadedState}>
        Video offline status: {downloadState}
      </Text>
      <View style={styles.actionsContainer}>
        {downloadState === OfflineState.Downloaded && (
          <Action
            text={'Load offline content'}
            onPress={() => {
              player.loadOfflineContent(offlineContentManager);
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
  player: {
    flex: 1,
    maxHeight: '30%',
  },
  actionsContainer: {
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
  loadedState: {
    fontSize: 16,
    backgroundColor: 'white',
    alignSelf: 'stretch',
    padding: 12,
    textAlign: 'center',
  },
});
