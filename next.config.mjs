export default {
  devIndicators: false,
  async rewrites() {
    return [{ source: "/:path*", destination: "/" }];
  },
};
