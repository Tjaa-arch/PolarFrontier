#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import "../Transport/PolarLAN.h"

// A stable origin keeps WKWebsiteDataStore saves across app upgrades.
// The handler serves only packaged game resources, never network URLs.
static NSString *const PFOrigin = @"polarfrontier://game/index.html";

@interface PFHost : NSObject <WKURLSchemeHandler, WKScriptMessageHandlerWithReply>
- (void)leaveRoom;
@end

@implementation PFHost {
    PFLan *_room;
}

- (instancetype)init {
    if ((self = [super init])) _room = pf_create();
    return self;
}
- (void)dealloc { pf_destroy(_room); }
- (void)leaveRoom { pf_close(_room); }

- (void)webView:(WKWebView *)view startURLSchemeTask:(id<WKURLSchemeTask>)task {
    NSURL *url = task.request.URL;
    NSArray<NSString *> *parts = url.pathComponents;
    NSDictionary *types = @{@"html":@"text/html", @"js":@"text/javascript",
                            @"ttf":@"font/ttf", @"png":@"image/png", @"webp":@"image/webp"};
    NSString *mime = types[url.pathExtension];
    BOOL nested = parts.count == 3 && [@[@"art", @"fonts"] containsObject:parts[1]];
    NSData *data = nil;
    if ([url.host isEqualToString:@"game"] && mime && (parts.count == 2 || nested) &&
        ![url.lastPathComponent containsString:@"/"]) {
        NSURL *root = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"web" isDirectory:YES];
        if (nested) root = [root URLByAppendingPathComponent:parts[1] isDirectory:YES];
        NSURL *file = [root URLByAppendingPathComponent:url.lastPathComponent];
        data = [NSData dataWithContentsOfURL:file options:NSDataReadingMappedIfSafe error:NULL];
    }
    if (!data) {
        [task didFailWithError:[NSError errorWithDomain:NSURLErrorDomain code:NSURLErrorFileDoesNotExist userInfo:nil]];
        return;
    }
    NSURLResponse *response = [[NSURLResponse alloc] initWithURL:url MIMEType:mime
        expectedContentLength:(NSInteger)data.length textEncodingName:nil];
    [task didReceiveResponse:response];
    [task didReceiveData:data];
    [task didFinish];
}
// File tasks finish synchronously on WebKit's main thread.
- (void)webView:(WKWebView *)view stopURLSchemeTask:(id<WKURLSchemeTask>)task {}

- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message
                 replyHandler:(void (^)(id, NSString *))reply {
    if (!message.frameInfo.isMainFrame ||
        ![message.webView.URL.absoluteString isEqualToString:PFOrigin] ||
        ![message.body isKindOfClass:NSDictionary.class]) {
        reply(nil, @"Invalid game origin");
        return;
    }
    NSDictionary *body = message.body;
    NSString *cmd = body[@"command"];
    if (![cmd isKindOfClass:NSString.class]) { reply(nil, @"Invalid command"); return; }
    if ([cmd isEqualToString:@"poll"]) {
        NSString *batch = [NSString stringWithUTF8String:pf_poll(_room)];
        reply(batch, batch ? nil : @"Invalid UTF-8");
        return;
    }
    if ([cmd isEqualToString:@"host"]) pf_host(_room);
    else if ([cmd isEqualToString:@"close"]) pf_close(_room);
    else if ([cmd isEqualToString:@"lock"]) pf_lock(_room);
    else if ([cmd isEqualToString:@"join"]) {
        NSString *ip = body[@"ip"];
        if (![ip isKindOfClass:NSString.class] || ip.length > 15) { reply(nil, @"Invalid IP"); return; }
        pf_join(_room, ip.UTF8String);
    } else if ([cmd isEqualToString:@"send"]) {
        NSNumber *to = body[@"to"];
        NSString *data = body[@"data"];
        if (![to isKindOfClass:NSNumber.class] || to.intValue < -1 || to.intValue > 2 ||
            ![data isKindOfClass:NSString.class] || data.length > 524288) {
            reply(nil, @"Invalid frame");
            return;
        }
        pf_send_bytes(_room, to.intValue, data.UTF8String, [data lengthOfBytesUsingEncoding:NSUTF8StringEncoding]);
    } else {
        reply(nil, @"Unknown command");
        return;
    }
    reply(@YES, nil);
}
@end

@interface PFController : UIViewController <WKNavigationDelegate>
- (void)saveSession;
@end

@implementation PFController {
    WKWebView *_game;
    PFHost *_host;
}
- (void)loadView {
    _host = [PFHost new];
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.websiteDataStore = WKWebsiteDataStore.defaultDataStore;
    config.allowsInlineMediaPlayback = YES;
    [config setURLSchemeHandler:_host forURLScheme:@"polarfrontier"];
    NSURL *bridgeURL = [NSBundle.mainBundle URLForResource:@"Bridge" withExtension:@"js"];
    NSString *source = [NSString stringWithContentsOfURL:bridgeURL encoding:NSUTF8StringEncoding error:NULL];
    WKUserContentController *scripts = config.userContentController;
    [scripts addScriptMessageHandlerWithReply:_host contentWorld:WKContentWorld.pageWorld name:@"polar"];
    [scripts addUserScript:[[WKUserScript alloc] initWithSource:source
        injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
    _game = [[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
    _game.navigationDelegate = self;
    _game.opaque = NO;
    _game.backgroundColor = [UIColor colorWithRed:0.035 green:0.08 blue:0.137 alpha:1];
    _game.scrollView.scrollEnabled = NO;
    _game.scrollView.bounces = NO;
    _game.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    _game.allowsLinkPreview = NO;
    self.view = _game;
    [_game loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:PFOrigin]]];
}
- (BOOL)prefersStatusBarHidden { return YES; }
- (BOOL)prefersHomeIndicatorAutoHidden { return YES; }
- (UIRectEdge)preferredScreenEdgesDeferringSystemGestures { return UIRectEdgeAll; }
- (void)saveSession {
    [_game evaluateJavaScript:@"if (typeof background === 'function') background()" completionHandler:nil];
}
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action
        decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    BOOL local = action.targetFrame.isMainFrame && [action.request.URL.absoluteString isEqualToString:PFOrigin];
    decisionHandler(local ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    [_host leaveRoom];
    [webView loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:PFOrigin]]];
}
@end

@interface PFScene : UIResponder <UIWindowSceneDelegate>
@property(nonatomic, strong) UIWindow *window;
@end
@implementation PFScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session
      options:(UISceneConnectionOptions *)connectionOptions {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController = [PFController new];
    [self.window makeKeyAndVisible];
}
- (void)sceneWillResignActive:(UIScene *)scene {
    [(PFController *)self.window.rootViewController saveSession];
    UIApplication.sharedApplication.idleTimerDisabled = NO;
}
- (void)sceneDidBecomeActive:(UIScene *)scene {
    UIApplication.sharedApplication.idleTimerDisabled = YES;
}
@end

@interface PFApp : UIResponder <UIApplicationDelegate>
@end
@implementation PFApp
@end

int main(int argc, char *argv[]) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass(PFApp.class));
    }
}
