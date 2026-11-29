import { useState } from 'react';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { colors } from '../theme';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
  Keyboard,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { supabase } from '../lib/supabase';

const MAX_SIZE = 50 * 1024 * 1024;

export default function Upload() {
  const router = useRouter();
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);

  const player = useVideoPlayer(asset?.uri ?? null, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  const pickVideo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: true,
      videoMaxDuration: 60,
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
      quality: 1,
    });
    if (!result.canceled) setAsset(result.assets[0]);
  };

  const publish = async () => {
    if (!asset) return;

    if (asset.fileSize && asset.fileSize > MAX_SIZE) {
      Alert.alert('Завеликий файл', 'Максимальний розмір відео: 50 МБ.');
      return;
    }

    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error('Ви не авторизовані');

      const ext = asset.uri.split('.').pop()?.toLowerCase() === 'mov' ? 'mov' : 'mp4';
      const contentType = ext === 'mov' ? 'video/quicktime' : 'video/mp4';
      const path = `${userId}/${Date.now()}.${ext}`;

      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        name: `video.${ext}`,
        type: contentType,
      } as any);

      const { error: uploadError } = await supabase.storage
        .from('videos')
        .upload(path, formData, { contentType });
        if (uploadError) throw uploadError;

        let thumbnailUrl: string | null = null;
        try {
          const thumb = await VideoThumbnails.getThumbnailAsync(asset.uri, {
            time: 500,
            quality: 0.7,
        });

        const thumbForm = new FormData();
        thumbForm.append('file', {
          uri: thumb.uri,
          name: 'thumb.jpg',
          type: 'image/jpeg',
        } as any);

        const thumbPath = `${userId}/${Date.now()}_thumb.jpg`;
        const { error: thumbError } = await supabase.storage
          .from('videos')
          .upload(thumbPath, thumbForm, { contentType: 'image/jpeg' });

        if (thumbError) console.warn('thumbnail upload error:', thumbError.message);
        else thumbnailUrl = supabase.storage.from('videos').getPublicUrl(thumbPath).data.publicUrl;
        } catch (e: any) {
          console.warn('thumbnail error:', e?.message);
        }

      const { data: urlData } = supabase.storage.from('videos').getPublicUrl(path);

      const { error: insertError } = await supabase.from('videos').insert({
        uri: urlData.publicUrl,
        description: description.trim(),
        thumbnail_uri: thumbnailUrl,
      });
      
      if (insertError) throw insertError;

      router.back();
    } catch (e: any) {
      Alert.alert('Не вдалося завантажити', e?.message ?? 'Невідома помилка');
    } finally {
      setUploading(false);
    }
  };

return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.container}>
          
          <View style={styles.header}>
            <Pressable onPress={() => router.back()} disabled={uploading}>
              <Text style={styles.cancel}>Скасувати</Text>
            </Pressable>
            <Text style={styles.title}>Нове відео</Text>
            <View style={{ width: 70 }} />
          </View>

          <Pressable style={styles.preview} onPress={pickVideo} disabled={uploading}>
            {asset ? (
              <VideoView
                player={player}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                nativeControls={false}
              />
            ) : (
              <Text style={styles.previewText}>Натисніть, щоб вибрати відео</Text>
            )}
          </Pressable>

          <TextInput
            style={styles.input}
            placeholderTextColor={colors.placeholder}
            placeholder="Опис і хештеги..."
            value={description}
            onChangeText={setDescription}
            maxLength={150}
            multiline
            blurOnSubmit={true}
            returnKeyType="done"
            editable={!uploading}
        />
          <Pressable
            style={[styles.button, (!asset || uploading) && { opacity: 0.5 }]}
            onPress={publish}
            disabled={!asset || uploading}
          >
            {uploading ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={styles.buttonText}>Опублікувати</Text>
            )}
          </Pressable>

          {uploading && <Text style={styles.hint}>Завантаження, це може тривати до хвилини…</Text>}
          
        </View>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surfaceDark, padding: 16, gap: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  cancel: { color: colors.textSoft, fontSize: 16, width: 70 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  preview: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewText: { color: colors.textMuted, fontSize: 16 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    minHeight: 70,
    borderWidth: 1,
    borderColor: colors.border,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    padding: 15,
    alignItems: 'center',
    marginBottom: 24,
  },
  buttonText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
  hint: { color: colors.textSoft, textAlign: 'center', marginBottom: 8 },
});