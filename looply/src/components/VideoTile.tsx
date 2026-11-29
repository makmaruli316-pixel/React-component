import { View, Text, Pressable, Image, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

export type TileVideo = {
  id: string;
  description: string;
  likes: number;
  thumbnail?: string | null;
};

type Props = {
  video: TileVideo;
  width: number;
  onPress: () => void;
  onDelete?: () => void;
  deleting?: boolean;
  deleteDisabled?: boolean;
};

export default function VideoTile({
  video,
  width,
  onPress,
  onDelete,
  deleting = false,
  deleteDisabled = false,
}: Props) {
  const hasThumb = !!video.thumbnail;

  return (
    <Pressable style={[styles.tile, { width, height: width * 1.4 }]} onPress={onPress}>
      {hasThumb ? (
        <>
          <Image source={{ uri: video.thumbnail! }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <View style={styles.scrim} />
        </>
      ) : (
        <>
          <Ionicons name="play-circle-outline" size={32} color={colors.textMuted} />
          <Text style={styles.text} numberOfLines={3}>
            {video.description || 'Без опису'}
          </Text>
        </>
      )}

      <View style={styles.likes}>
        <Ionicons name="heart" size={13} color={hasThumb ? colors.onVideo : colors.accent} />
        <Text style={[styles.likesText, hasThumb && { color: colors.onVideo }]}>{video.likes}</Text>
      </View>

      {onDelete &&
        (deleting ? (
          <View style={styles.delete}>
            <ActivityIndicator color={colors.onVideo} size="small" />
          </View>
        ) : (
          <Pressable style={styles.delete} onPress={onDelete} hitSlop={8} disabled={deleteDisabled}>
            <Ionicons name="trash-outline" size={16} color={colors.onVideo} />
          </Pressable>
        ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  text: { color: colors.text, fontSize: 12, textAlign: 'center' },
  likes: { position: 'absolute', bottom: 6, left: 8, flexDirection: 'row', gap: 4, alignItems: 'center' },
  likesText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  delete: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});