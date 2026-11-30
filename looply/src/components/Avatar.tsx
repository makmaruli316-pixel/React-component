import { View, Text, Image } from 'react-native';
import { colors } from '../theme';

export default function Avatar({
  uri,
  name,
  size,
}: {
  uri?: string | null;
  name: string;
  size: number;
}) {
  const style = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={style} />;
  return (
    <View
      style={[style, { backgroundColor: colors.avatar, alignItems: 'center', justifyContent: 'center' }]}
    >
      <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: size * 0.4 }}>
        {(name[0] ?? '?').toUpperCase()}
      </Text>
    </View>
  );
}