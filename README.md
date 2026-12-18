# README

Folio is a simple offline-first OPML news reader built with Expo and React Native. It starts with a labeled demo reading list, imports categorized subscriptions from OPML files, and stores feed settings, saved stories, and downloaded story summaries on the device. The default subscription is `https://sabas.pages.dev/all.opml`.

Use **Sync feeds** while online to refresh the OPML subscriptions and download recent stories from enabled feeds. The reader includes category filters, local search, saved stories, source toggles, article sharing and links, text sizing, and age-based cache cleanup. An optional setting tries to save readable text for up to 20 recent articles during sync; it is off by default. The reader uses full article text included in a feed when available, then tries the publisher page, and also offers a per-article download action. Some publishers block downloads. Web feed requests use a small server route to work around publisher CORS restrictions. Sync checks every enabled feed in batches of six; individual feeds can still be unavailable or malformed.

There is no backend. Local data is stored with AsyncStorage; the initial stories are clearly labeled demo content until a successful feed sync replaces them.

Story and source lists are virtualized so only nearby rows render, and local changes are written to storage in a short batch instead of serializing the entire cache on every tap.

This app was built with ❤️ using [Draftbit](https://draftbit.com), [Expo](https://expo.dev), and [React Native](https://reactnative.dev).

## Docs

Check out the [documentation site](https://help.draftbit.com) for in-depth info on working with Draftbit, publishing your app locally, and other helpful info.

## Community

Join the Draftbit [online community](https://community.draftbit.com) to connect with other users, ask questions, share progress, and more.

## Videos

Check out our [YouTube](https://youtube.com/draftbit) channel for tutorials, office hours, and other helpful content.
