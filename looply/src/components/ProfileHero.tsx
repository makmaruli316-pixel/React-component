import { View, Text, Image, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

type Props = {
  bannerUri?: string | null;
  avatarUri?: string | null;
  name: string;
  editable?: boolean;
  busy?: 'avatar' | 'banner' | null;
  onEditBanner?: () => void;
  onEditAvatar?: () => void;
};

export default function ProfileHero({
  bannerUri,
  avatarUri,
  name,
  editable = false,
  busy = null,
  onEditBanner,
  onEditAvatar,
}: Props) {
  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.banner}
        onPress={onEditBanner}
        disabled={!editable || !!busy}
      >
        {bannerUri ? (
          <Image source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : editable ? (
          <Text style={styles.placeholder}>Додати банер</Text>
        ) : null}

        {editable && (
          <View style={[styles.badge, styles.bannerBadge]}>
            {busy === 'banner' ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Ionicons name="camera" size={16} color={colors.onAccent} />
            )}
          </View>
        )}
      </Pressable>

      <Pressable
        style={styles.avatarWrap}
        onPress={onEditAvatar}
        disabled={!editable || !!busy}
      >
        <View style={styles.ring}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
          ) : (
            <View style={[styles.avatarImage, styles.letter]}>
              <Text style={styles.letterText}>{(name[0] ?? '?').toUpperCase()}</Text>
            </View>
          )}
        </View>

        {editable && (
          <View style={[styles.badge, styles.avatarBadge]}>
            {busy === 'avatar' ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Ionicons name="camera" size={14} color={colors.onAccent} />
            )}
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center' },
  banner: {
    alignSelf: 'stretch',
    height: 150,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholder: { color: colors.textMuted, fontSize: 14 },
  avatarWrap: { marginTop: -52 },
  ring: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 3,
    borderColor: colors.accent,
    padding: 3,
    backgroundColor: colors.background,
  },
  avatarImage: { width: 92, height: 92, borderRadius: 46 },
  letter: { backgroundColor: colors.avatar, alignItems: 'center', justifyContent: 'center' },
  letterText: { color: colors.onAccent, fontSize: 38, fontWeight: '700' },
  badge: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBadge: { right: 10, bottom: 10, width: 32, height: 32, borderRadius: 16 },
  avatarBadge: { right: 0, bottom: 2, width: 28, height: 28, borderRadius: 14 },
});