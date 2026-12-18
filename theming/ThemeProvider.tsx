import {
  ReactNode,
  createContext,
  useState,
  useMemo,
  useContext,
  useCallback,
  useEffect,
} from 'react';
import { Theme } from './Theme';
import lightTheme from './themes/light';
import { Platform, View } from 'react-native';
import { vars } from 'nativewind';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (name: string) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: lightTheme,
  setTheme: () => {},
});

export const ThemeProvider = ({
  initialThemeName,
  themes,
  children,
}: {
  initialThemeName: string;
  themes: Theme[];
  children: ReactNode;
}) => {
  if (themes.length === 0) {
    throw new Error('At least one theme must be provided in the ThemeProvider');
  }

  const [currentTheme, setCurrentTheme] = useState<Theme>(() => {
    const theme = themes.find((theme) => theme.name === initialThemeName);
    if (!theme) {
      // eslint-disable-next-line no-console
      console.warn(`Theme '${initialThemeName}' not found, falling back to ${themes[0].name}`);
      return themes[0];
    }
    return theme;
  });

  const setTheme = useCallback(
    (name: string) => {
      const theme = themes.find((theme) => theme.name === name);
      if (!theme) {
        // eslint-disable-next-line no-console
        console.warn(`Theme '${name}' not found, skipping setting theme`);
        return;
      }
      setCurrentTheme(theme);
    },
    [themes]
  );

  const themeContextValue: ThemeContextValue = useMemo(
    () => ({
      theme: currentTheme,
      setTheme,
    }),
    [currentTheme, setTheme]
  );

  // Flatten to variables that can be referenced in CSS/Tailwind classes
  // `h1: { fontSize: 24 }` -> Transforms to the following css variable: `--h1-fontSize: 24px`
  const flattenedTypographyVariables = useMemo(() => {
    const flattened: Record<string, string> = {};
    Object.entries(currentTheme.typography).forEach(([typographyItem, values]) => {
      if (values) {
        Object.entries(values).forEach(([key, value]) => {
          if (value !== undefined) {
            flattened[`${typographyItem}-${key}`] = value;
          }
        });
      }
    });
    return flattened;
  }, [currentTheme.typography]);

  // Strip the hsl() from the colors since they're used in the tailwind config with an assumption
  // of just the raw hsl values without the wrapping hsl(...)
  const strippedHslColors = useMemo(() => {
    const stripped: Record<string, string> = {};
    Object.entries(currentTheme.colors).forEach(([key, value]) => {
      if (value.startsWith('hsl(')) {
        stripped[key] = value.replace('hsl(', '').replace(')', '');
      }
    });
    return stripped;
  }, [currentTheme.colors]);

  const themeVariables = useMemo(
    () => ({ ...strippedHslColors, ...flattenedTypographyVariables }),
    [strippedHslColors, flattenedTypographyVariables]
  );

  // On web, react-native `Modal` (and anything else portaled to document.body) renders outside
  // the wrapper View below, so also set the variables on the document root for it to inherit
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const rootStyle = globalThis.document.documentElement.style;
    Object.entries(themeVariables).forEach(([key, value]) => {
      rootStyle.setProperty(`--${key}`, value);
    });
  }, [themeVariables]);

  return (
    <ThemeContext.Provider value={themeContextValue}>
      <View className="h-full w-full" style={vars(themeVariables)}>
        {children}
      </View>
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  return useContext(ThemeContext);
};
