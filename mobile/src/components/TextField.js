import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, fonts, radius, spacing } from '../theme';

export default function TextField({ label, error, hint, style, inputStyle, ...inputProps }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.wrap, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.placeholder}
        {...inputProps}
        onFocus={(e) => {
          setFocused(true);
          if (inputProps.onFocus) inputProps.onFocus(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          if (inputProps.onBlur) inputProps.onBlur(e);
        }}
        style={[
          styles.input,
          focused && styles.inputFocused,
          error && styles.inputError,
          inputStyle,
        ]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: spacing.xs + 2,
  },
  input: {
    minHeight: 54,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.sans,
    fontSize: 17,
    color: colors.text,
  },
  inputFocused: {
    borderColor: colors.primary,
  },
  inputError: {
    borderColor: colors.danger,
  },
  error: {
    marginTop: spacing.xs,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.danger,
  },
  hint: {
    marginTop: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
});
