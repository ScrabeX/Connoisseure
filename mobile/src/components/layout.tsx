import { View, type ViewProps, type ViewStyle } from 'react-native';

type BoxProps = ViewProps & {
  gap?: number;
  align?: ViewStyle['alignItems'];
  justify?: ViewStyle['justifyContent'];
  flex?: number;
};

export function Row({ gap, align = 'center', justify, flex, style, ...props }: BoxProps) {
  return <View {...props} style={[{ flexDirection: 'row', gap, alignItems: align, justifyContent: justify, flex, minWidth: 0 }, style]} />;
}

export function Col({ gap, align, justify, flex, style, ...props }: BoxProps) {
  return <View {...props} style={[{ gap, alignItems: align, justifyContent: justify, flex, minWidth: 0 }, style]} />;
}
