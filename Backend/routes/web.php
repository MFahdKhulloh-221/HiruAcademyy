<?php

use App\Http\Controllers\AccessGrantController;
use App\Http\Controllers\AdminAffiliateController;
use App\Http\Controllers\AdminAnalyticsController;
use App\Http\Controllers\AdminBlogCatalogController;
use App\Http\Controllers\AdminCertificateIssuerController;
use App\Http\Controllers\AdminCheckpointController;
use App\Http\Controllers\AdminCommissionController;
use App\Http\Controllers\AdminDailyPracticeController;
use App\Http\Controllers\AdminLearningController;
use App\Http\Controllers\AdminMediaController;
use App\Http\Controllers\AdminNotificationController;
use App\Http\Controllers\AdminPayoutController;
use App\Http\Controllers\AdminPlacementController;
use App\Http\Controllers\AdminPlacementLeadController;
use App\Http\Controllers\AdminProgramAchievementController;
use App\Http\Controllers\AdminPublicContentController;
use App\Http\Controllers\AdminScheduleReplayController;
use App\Http\Controllers\AdminSettingsController;
use App\Http\Controllers\AdminTryOutController;
use App\Http\Controllers\AdminTryOutReportController;
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\AffiliateWithdrawalController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CommunityChatController;
use App\Http\Controllers\CommunityController;
use App\Http\Controllers\EffectiveAccessController;
use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\LandingHeroController;
use App\Http\Controllers\ProgramController;
use App\Http\Controllers\ProgramOfferController;
use App\Http\Controllers\PromotionController;
use App\Http\Controllers\PublicContentController;
use App\Http\Controllers\PublicPlacementController;
use App\Http\Controllers\ReferralCreditController;
use App\Http\Controllers\StudentAffiliateController;
use App\Http\Controllers\StudentAssessmentController;
use App\Http\Controllers\StudentCheckpointController;
use App\Http\Controllers\StudentDailyPracticeController;
use App\Http\Controllers\StudentGamificationController;
use App\Http\Controllers\StudentLearningController;
use App\Http\Controllers\StudentNotificationController;
use App\Http\Controllers\StudentProfileAvatarController;
use App\Http\Controllers\StudentProgramAchievementController;
use App\Http\Controllers\StudentScheduleReplayController;
use App\Http\Controllers\StudentTestimonialController;
use App\Http\Controllers\StudentTryOutController;
use App\Services\BlogCatalogService;
use App\Services\LearningContentService;
use App\Services\PlacementService;
use App\Services\PublicContentService;
use App\Services\ScheduleReplayService;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\AuthenticateSession;

Route::prefix('api')->middleware(['throttle:api', AuthenticateSession::class])->group(function () {
    Route::middleware(['auth:sanctum', 'active', 'role:admin'])->prefix('admin')->group(function () {
        Route::get('analytics', [AdminAnalyticsController::class, 'show']);
        Route::get('analytics/realtime', [AdminAnalyticsController::class, 'realtime']);
        Route::get('certificate-issuer', [AdminCertificateIssuerController::class, 'show']);
        Route::post('certificate-issuer', [AdminCertificateIssuerController::class, 'update']);
        Route::get('program-achievements', [AdminProgramAchievementController::class, 'index']);
        Route::patch('program-achievements/{program}', [AdminProgramAchievementController::class, 'update'])->whereNumber('program');
        Route::get('program-achievements/{program}/preview', [AdminProgramAchievementController::class, 'preview'])->whereNumber('program');
        Route::prefix('checkpoint-packages')->group(function () {
            Route::get('/', [AdminCheckpointController::class, 'index']);
            Route::post('/', [AdminCheckpointController::class, 'store']);
            Route::get('{package}', [AdminCheckpointController::class, 'show']);
            Route::patch('{package}', [AdminCheckpointController::class, 'update']);
            Route::put('{package}/studio', [AdminCheckpointController::class, 'studio']);
            Route::delete('{package}', [AdminCheckpointController::class, 'destroy']);
            Route::post('{package}/questions', [AdminCheckpointController::class, 'storeQuestion']);
            Route::post('{package}/questions/publish', [AdminCheckpointController::class, 'publishQuestions']);
            Route::patch('{package}/questions/{question}', [AdminCheckpointController::class, 'updateQuestion']);
            Route::delete('{package}/questions/{question}', [AdminCheckpointController::class, 'destroyQuestion']);
        });
        foreach (array_keys(BlogCatalogService::RESOURCES) as $resource) {
            Route::get($resource, [AdminBlogCatalogController::class, 'index'])->defaults('resource', $resource);
            Route::post($resource, [AdminBlogCatalogController::class, 'store'])->defaults('resource', $resource);
            Route::patch("$resource/{content}", [AdminBlogCatalogController::class, 'update'])->whereNumber('content')->defaults('resource', $resource);
            Route::delete("$resource/{content}", [AdminBlogCatalogController::class, 'destroy'])->whereNumber('content')->defaults('resource', $resource);
        }
        Route::post('media', [AdminMediaController::class, 'store']);
        Route::delete('media', [AdminMediaController::class, 'destroy']);
        foreach (array_keys(ScheduleReplayService::RESOURCES) as $resource) {
            Route::get($resource, [AdminScheduleReplayController::class, 'index'])->defaults('resource', $resource);
            Route::post($resource, [AdminScheduleReplayController::class, 'store'])->defaults('resource', $resource);
            Route::get("$resource/{content}", [AdminScheduleReplayController::class, 'show'])->whereNumber('content')->defaults('resource', $resource);
            Route::patch("$resource/{content}", [AdminScheduleReplayController::class, 'update'])->whereNumber('content')->defaults('resource', $resource);
            Route::delete("$resource/{content}", [AdminScheduleReplayController::class, 'destroy'])->whereNumber('content')->defaults('resource', $resource);
        }
        Route::post('mini-checkpoint-questions/batch', [AdminLearningController::class, 'miniBatch']);
        foreach (array_keys(LearningContentService::RESOURCES) as $resource) {
            Route::get($resource, [AdminLearningController::class, 'index'])->defaults('resource', $resource);
            Route::post($resource, [AdminLearningController::class, 'store'])->defaults('resource', $resource);
            Route::get("$resource/{content}", [AdminLearningController::class, 'show'])->whereNumber('content')->defaults('resource', $resource);
            Route::patch("$resource/{content}", [AdminLearningController::class, 'update'])->whereNumber('content')->defaults('resource', $resource);
            Route::delete("$resource/{content}", [AdminLearningController::class, 'destroy'])->whereNumber('content')->defaults('resource', $resource);
        }
        foreach (array_keys(PublicContentService::RESOURCES) as $resource) {
            Route::get($resource, [AdminPublicContentController::class, 'index'])->defaults('resource', $resource);
            Route::post($resource, [AdminPublicContentController::class, 'store'])->defaults('resource', $resource);
            Route::get("$resource/{content}", [AdminPublicContentController::class, 'show'])->whereNumber('content')->defaults('resource', $resource);
            Route::patch("$resource/{content}", [AdminPublicContentController::class, 'update'])->whereNumber('content')->defaults('resource', $resource);
            Route::delete("$resource/{content}", [AdminPublicContentController::class, 'destroy'])->whereNumber('content')->defaults('resource', $resource);
        }
        foreach (array_keys(PlacementService::RESOURCES) as $resource) {
            Route::get($resource, [AdminPlacementController::class, 'index'])->defaults('resource', $resource);
            Route::post($resource, [AdminPlacementController::class, 'store'])->defaults('resource', $resource);
            Route::get("$resource/{content}", [AdminPlacementController::class, 'show'])->whereNumber('content')->defaults('resource', $resource);
            Route::patch("$resource/{content}", [AdminPlacementController::class, 'update'])->whereNumber('content')->defaults('resource', $resource);
            Route::delete("$resource/{content}", [AdminPlacementController::class, 'destroy'])->whereNumber('content')->defaults('resource', $resource);
        }
        Route::patch('placement-configs/{content}/availability', [AdminPlacementController::class, 'updateAvailability'])->whereNumber('content');
        Route::post('placement-configs/{config}/preview', [PublicPlacementController::class, 'preview'])->whereNumber('config');
        Route::get('placement-previews/{attempt}', [PublicPlacementController::class, 'show'])->whereNumber('attempt');
        Route::put('placement-previews/{attempt}/answers', [PublicPlacementController::class, 'save'])->whereNumber('attempt');
        Route::post('placement-previews/{attempt}/submit', [PublicPlacementController::class, 'submit'])->whereNumber('attempt');
        Route::get('placement-leads', [AdminPlacementLeadController::class, 'index']);
        Route::patch('placement-leads/{attempt}', [AdminPlacementLeadController::class, 'update']);
        Route::patch('offers/{offer}', [ProgramOfferController::class, 'update']);
        Route::get('notifications', [AdminNotificationController::class, 'index']);
        Route::post('notifications', [AdminNotificationController::class, 'store']);
        Route::get('notifications/{notification}', [AdminNotificationController::class, 'show'])->whereNumber('notification');
        Route::patch('notifications/{notification}', [AdminNotificationController::class, 'update'])->whereNumber('notification');
        Route::delete('notifications/{notification}', [AdminNotificationController::class, 'destroy'])->whereNumber('notification');
        Route::get('affiliates', [AdminAffiliateController::class, 'index']);
        Route::post('affiliates', [AdminAffiliateController::class, 'store']);
        Route::get('affiliates/{affiliate}', [AdminAffiliateController::class, 'show']);
        Route::patch('affiliates/{affiliate}', [AdminAffiliateController::class, 'update']);
        Route::delete('affiliates/{affiliate}', [AdminAffiliateController::class, 'destroy']);
        Route::post('invoices/{invoice}/affiliate-attribution', [AdminAffiliateController::class, 'attribute']);
        Route::get('commissions', [AdminCommissionController::class, 'index']);
        Route::get('commissions/{commission}', [AdminCommissionController::class, 'show']);
        Route::prefix('daily-practices')->group(function () {
            $controller = AdminDailyPracticeController::class;
            Route::get('/', [$controller, 'index']);
            Route::post('/', [$controller, 'store']);
            Route::get('{practice}', [$controller, 'show']);
            Route::patch('{practice}', [$controller, 'update']);
            Route::delete('{practice}', [$controller, 'destroy']);
            Route::put('{practice}/studio', [$controller, 'studio']);
            Route::get('{practice}/reports', [$controller, 'reports']);
            Route::get('{practice}/reports/participants', [$controller, 'participants']);
            Route::get('{practice}/reports/attempts/{attempt}', [$controller, 'reportAttempt'])->whereNumber('attempt');
        });
        Route::get('try-out-collections', [AdminTryOutController::class, 'collections']);
        Route::post('try-out-collections', [AdminTryOutController::class, 'storeCollection']);
        Route::patch('try-out-collections/{collection}', [AdminTryOutController::class, 'updateCollection']);
        Route::get('try-out-collections/{collection}/deletion-summary', [AdminTryOutController::class, 'collectionDeletionSummary'])->whereNumber('collection');
        Route::delete('try-out-collections/{collection}', [AdminTryOutController::class, 'destroyCollection'])->whereNumber('collection');
        Route::prefix('try-outs')->group(function () {
            Route::get('/', [AdminTryOutController::class, 'index']);
            Route::post('/', [AdminTryOutController::class, 'store']);
            Route::prefix('{tryOut}/reports')->whereNumber('tryOut')->group(function () {
                Route::get('/', [AdminTryOutReportController::class, 'overview']);
                Route::get('participants', [AdminTryOutReportController::class, 'participants']);
                Route::get('attempts/{attempt}', [AdminTryOutReportController::class, 'attempt'])->whereNumber('attempt');
                Route::get('export.xlsx', [AdminTryOutReportController::class, 'export']);
            });
            Route::get('{tryOut}', [AdminTryOutController::class, 'show']);
            Route::patch('{tryOut}', [AdminTryOutController::class, 'update']);
            Route::put('{tryOut}/studio', [AdminTryOutController::class, 'studio']);
            Route::delete('{tryOut}', [AdminTryOutController::class, 'destroy']);
            Route::post('{tryOut}/questions', [AdminTryOutController::class, 'storeQuestion']);
            Route::post('{tryOut}/questions/publish', [AdminTryOutController::class, 'publishQuestions']);
            Route::patch('{tryOut}/questions/{question}', [AdminTryOutController::class, 'updateQuestion']);
            Route::delete('{tryOut}/questions/{question}', [AdminTryOutController::class, 'destroyQuestion']);
        });
        Route::get('referral-program', [ReferralCreditController::class, 'admin']);
        Route::patch('referral-program', [ReferralCreditController::class, 'settings']);
        Route::post('referral-program/invoices/{invoice}/control', [ReferralCreditController::class, 'control']);
        Route::patch('referral-program/codes/{affiliate}', [ReferralCreditController::class, 'code']);
        Route::get('affiliate-audits', [AffiliateWithdrawalController::class, 'audits']);
        Route::get('affiliate-settings', [AffiliateWithdrawalController::class, 'settings']);
        Route::get('affiliate-withdrawals', [AffiliateWithdrawalController::class, 'index']);
        Route::get('affiliate-withdrawals/{withdrawal}/destination', [AffiliateWithdrawalController::class, 'destination'])->whereNumber('withdrawal')->middleware('throttle:20,1');
        Route::post('commissions/{commission}/hold', [AffiliateWithdrawalController::class, 'hold']);
        Route::get('payouts', [AdminPayoutController::class, 'index']);
        Route::get('landing/hero', [LandingHeroController::class, 'show']);
        Route::patch('landing/hero/draft', [LandingHeroController::class, 'draft']);
        Route::post('landing/hero/publish', [LandingHeroController::class, 'publish']);
        Route::get('settings', [AdminSettingsController::class, 'index']);
        Route::patch('settings', [AdminSettingsController::class, 'update']);
        Route::get('users', [AdminUserController::class, 'index']);
        Route::patch('users/{user}/status', [AdminUserController::class, 'updateStatus'])->whereNumber('user');
        Route::post('invoices', [InvoiceController::class, 'adminStore']);
        Route::get('invoices', [InvoiceController::class, 'index']);
        Route::get('invoices/{invoice}', [InvoiceController::class, 'show']);
        Route::post('invoices/{invoice}/transition', [InvoiceController::class, 'transition']);
        Route::delete('invoices/{invoice}', [InvoiceController::class, 'destroy']);
        Route::post('invoices/{invoice}/cancel', [InvoiceController::class, 'cancel']);
        Route::get('users/{user}/effective-access', [EffectiveAccessController::class, 'admin']);
        Route::get('users/{user}/access', [AccessGrantController::class, 'index']);
        Route::post('users/{user}/access', [AccessGrantController::class, 'store']);
        Route::patch('access/{grant}', [AccessGrantController::class, 'update']);
        Route::delete('access/{grant}', [AccessGrantController::class, 'destroy']);
        Route::get('promotions', [PromotionController::class, 'index']);
        Route::post('promotions', [PromotionController::class, 'store']);
        Route::patch('promotions/{promotion}', [PromotionController::class, 'update']);
        Route::delete('promotions/{promotion}', [PromotionController::class, 'destroy']);
        Route::get('community/moderation', [CommunityChatController::class, 'moderationIndex']);
        Route::patch('community/reports/{report}', [CommunityChatController::class, 'handleReport'])->whereNumber('report');
        Route::patch('community/threads/{thread}', [CommunityController::class, 'adminUpdateThread']);
        Route::patch('community/replies/{reply}', [CommunityController::class, 'adminUpdateReply']);
    });
    Route::middleware(['auth:sanctum', 'active', 'role:student'])->prefix('student')->group(function () {
        Route::get('program-achievements', [StudentProgramAchievementController::class, 'index']);
        Route::get('program-achievements/notices', [StudentProgramAchievementController::class, 'notices']);
        Route::get('program-achievements/programs/{program}/status', [StudentProgramAchievementController::class, 'status'])->whereNumber('program');
        Route::post('program-achievements/{achievement}/dismiss-notice', [StudentProgramAchievementController::class, 'dismissNotice'])->whereNumber('achievement');
        Route::get('program-achievements/{achievement}', [StudentProgramAchievementController::class, 'show'])->whereNumber('achievement');
        Route::patch('program-achievements/{achievement}/name', [StudentProgramAchievementController::class, 'updateName'])->whereNumber('achievement');
        Route::post('program-achievements/programs/{program}/reconcile', [StudentProgramAchievementController::class, 'reconcile'])->whereNumber('program')->middleware('throttle:20,1');
        Route::get('checkpoint-packages', [StudentCheckpointController::class, 'index']);
        Route::get('checkpoint-packages/{package}', [StudentCheckpointController::class, 'show']);
        Route::post('checkpoint-packages/{package}/attempts', [StudentCheckpointController::class, 'start'])->name('assessment.checkpoint.start');
        Route::get('checkpoint-packages/{package}/history', [StudentCheckpointController::class, 'history']);
        Route::get('checkpoint-packages/{package}/attempts/{attempt}', [StudentCheckpointController::class, 'attempt']);
        Route::put('checkpoint-packages/{package}/attempts/{attempt}/answers', [StudentCheckpointController::class, 'save'])->name('assessment.checkpoint.answers');
        Route::post('checkpoint-packages/{package}/attempts/{attempt}/submit', [StudentCheckpointController::class, 'submit'])->name('assessment.checkpoint.submit');
        Route::post('checkpoint-packages/{package}/attempts/{attempt}/abandon', [StudentCheckpointController::class, 'abandon']);
        Route::get('checkpoint-packages/{package}/attempts/{attempt}/result', [StudentCheckpointController::class, 'result']);
        Route::get('checkpoint-packages/{package}/attempts/{attempt}/review', [StudentCheckpointController::class, 'review']);
        Route::get('testimonial', [StudentTestimonialController::class, 'show']);
        Route::put('testimonial', [StudentTestimonialController::class, 'update']);
        Route::post('profile/avatar', [StudentProfileAvatarController::class, 'store']);
        Route::delete('profile/avatar', [StudentProfileAvatarController::class, 'destroy']);
        Route::get('gamification', [StudentGamificationController::class, 'show']);
        Route::get('leaderboard', [StudentGamificationController::class, 'leaderboard']);
        Route::get('dashboard', [StudentLearningController::class, 'dashboard']);
        Route::get('library', [StudentLearningController::class, 'library']);
        Route::get('flashcards', [StudentLearningController::class, 'flashcards']);
        Route::get('progress', [StudentLearningController::class, 'overallProgress']);
        Route::get('notifications', [StudentNotificationController::class, 'index']);
        Route::patch('notifications/{notification}/read', [StudentNotificationController::class, 'read'])->whereNumber('notification');
        Route::post('notifications/read-all', [StudentNotificationController::class, 'readAll']);
        Route::post('referral-quote', [ReferralCreditController::class, 'quote']);
        Route::get('affiliate', [StudentAffiliateController::class, 'show']);
        Route::post('affiliate/validate', [AffiliateWithdrawalController::class, 'validateReferral'])->middleware('throttle:20,1');
        Route::get('class-schedules', [StudentScheduleReplayController::class, 'schedules']);
        Route::get('class-schedules/{schedule}', [StudentScheduleReplayController::class, 'schedule'])->whereNumber('schedule');
        Route::get('replays', [StudentScheduleReplayController::class, 'replays']);
        Route::get('replay-playlists/{playlist}', [StudentScheduleReplayController::class, 'playlist'])->whereNumber('playlist');
        Route::prefix('programs/{program}/chapters/{chapter}')->group(function () {
            Route::get('progress', [StudentAssessmentController::class, 'progress']);
            Route::post('completions', [StudentAssessmentController::class, 'complete']);
            Route::post('attempts', [StudentAssessmentController::class, 'start'])->name('assessment.learning.start');
            Route::get('attempts/current', [StudentAssessmentController::class, 'current']);
            Route::get('attempts/{attempt}', [StudentAssessmentController::class, 'show']);
            Route::put('attempts/{attempt}/answers', [StudentAssessmentController::class, 'save'])->name('assessment.learning.answers');
            Route::post('attempts/{attempt}/submit', [StudentAssessmentController::class, 'submit'])->name('assessment.learning.submit');
            Route::get('attempts/{attempt}/review', [StudentAssessmentController::class, 'review']);
        });
        Route::prefix('daily-practices')->group(function () {
            $controller = StudentDailyPracticeController::class;
            Route::get('/', [$controller, 'index']);
            Route::get('{practice}', [$controller, 'show']);
            Route::post('{practice}/attempt', [$controller, 'start'])->name('assessment.daily.start');
            Route::get('{practice}/attempt', [$controller, 'attempt']);
            Route::put('{practice}/answers', [$controller, 'answers'])->name('assessment.daily.answers');
            Route::post('{practice}/submit', [$controller, 'submit'])->name('assessment.daily.submit');
            Route::get('{practice}/review', [$controller, 'review']);
        });
        Route::prefix('try-outs')->group(function () {
            Route::get('/', [StudentTryOutController::class, 'index']);
            Route::get('{tryOut}', [StudentTryOutController::class, 'show']);
            Route::get('{tryOut}/history', [StudentTryOutController::class, 'history']);
            Route::post('{tryOut}/attempts', [StudentTryOutController::class, 'start'])->name('assessment.tryout.start');
            Route::get('{tryOut}/attempts/{attempt}', [StudentTryOutController::class, 'attempt']);
            Route::put('{tryOut}/attempts/{attempt}/answers', [StudentTryOutController::class, 'save'])->name('assessment.tryout.answers');
            Route::post('{tryOut}/attempts/{attempt}/next-session', [StudentTryOutController::class, 'nextSession'])->name('assessment.tryout.next-session');
            Route::post('{tryOut}/attempts/{attempt}/abandon', [StudentTryOutController::class, 'abandon']);
            Route::post('{tryOut}/attempts/{attempt}/submit', [StudentTryOutController::class, 'submit'])->name('assessment.tryout.submit');
            Route::get('{tryOut}/attempts/{attempt}/review', [StudentTryOutController::class, 'review']);
        });
        Route::get('programs/{program}/chapters', [StudentLearningController::class, 'index']);
        Route::get('programs/{program}/chapters/{chapter}', [StudentLearningController::class, 'show']);
        Route::get('invoices', [InvoiceController::class, 'index']);
        Route::post('invoices', [InvoiceController::class, 'store']);
        Route::get('invoices/{invoice}', [InvoiceController::class, 'show']);
        Route::post('invoices/{invoice}/submit', [InvoiceController::class, 'submit']);
        Route::post('invoices/{invoice}/mark-paid', [InvoiceController::class, 'markPaid']);
    });
    Route::get('student/access', [EffectiveAccessController::class, 'student'])
        ->middleware(['auth:sanctum', 'active', 'role:student']);
    Route::get('showcase', [PublicContentController::class, 'showcase']);
    Route::get('sensei-profiles', [PublicContentController::class, 'sensei']);
    Route::get('testimonials', [PublicContentController::class, 'testimonials']);
    Route::get('blog', [PublicContentController::class, 'blog']);
    Route::get('blog/{slug}', [PublicContentController::class, 'article']);
    Route::prefix('assessment-audio/{domain}/{attempt}/{question}')
        ->where(['domain' => 'learning|placement|tryout|checkpoint|daily-practice', 'attempt' => '[1-9][0-9]{0,17}', 'question' => '[1-9][0-9]{0,17}'])
        ->group(function () {
            Route::get('', [\App\Http\Controllers\AssessmentAudioController::class, 'status']);
            Route::post('{action}', [\App\Http\Controllers\AssessmentAudioController::class, 'mutate'])->where('action', 'reserve|commit|release');
        });

    Route::get('placement', [PublicPlacementController::class, 'index']);
    Route::post('placement/attempts', [PublicPlacementController::class, 'start'])->block();
    Route::get('placement/attempts/current', [PublicPlacementController::class, 'current'])->middleware(['auth:sanctum', 'active', 'role:student']);
    Route::get('placement/attempts/{attempt}', [PublicPlacementController::class, 'show'])->whereNumber('attempt');
    Route::put('placement/attempts/{attempt}/answers', [PublicPlacementController::class, 'save'])->whereNumber('attempt');
    Route::post('placement/attempts/{attempt}/submit', [PublicPlacementController::class, 'submit'])->whereNumber('attempt');
    Route::get('public/analytics-config', [PublicContentController::class, 'analyticsConfig']);
    Route::get('public/landing/hero', [LandingHeroController::class, 'publicShow']);
    Route::get('public/offers', [ProgramOfferController::class, 'publicIndex']);
    Route::get('admin/offers', [ProgramOfferController::class, 'adminIndex'])
        ->middleware(['auth:sanctum', 'active', 'role:admin']);
    Route::post('admin/programs', [ProgramController::class, 'store'])->middleware(['auth:sanctum', 'active', 'role:admin']);
    Route::patch('admin/programs/{program}', [ProgramController::class, 'update'])->whereNumber('program')->middleware(['auth:sanctum', 'active', 'role:admin']);
    Route::delete('admin/programs/{program}', [ProgramController::class, 'destroy'])->whereNumber('program')->middleware(['auth:sanctum', 'active', 'role:admin']);
    Route::get('public/programs', [ProgramController::class, 'publicIndex']);
    Route::get('admin/programs', [ProgramController::class, 'adminIndex'])
        ->middleware(['auth:sanctum', 'active', 'role:admin']);

    Route::prefix('auth')->withoutMiddleware('throttle:api')->middleware('throttle:identity')->group(function () {
        Route::post('register', [AuthController::class, 'register']);
        Route::post('login', [AuthController::class, 'login']);
        Route::post('logout', [AuthController::class, 'logout'])->middleware(['auth:sanctum']);
        Route::post('forgot-password', [AuthController::class, 'forgot'])->middleware('throttle:recovery');
        Route::post('verify-recovery-otp', [AuthController::class, 'verifyOtp'])->middleware('throttle:recovery');
        Route::get('reset-grant', [AuthController::class, 'resetGrant'])->middleware('throttle:recovery');
        Route::post('reset-password', [AuthController::class, 'reset'])->middleware('throttle:recovery');
    });

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::get('community/topics', [CommunityController::class, 'topics']);
        Route::get('community/topics/{topic}/room', [CommunityChatController::class, 'room'])->whereNumber('topic');
        Route::get('community/rooms/{room}/messages', [CommunityChatController::class, 'messages'])->whereNumber('room');
        Route::post('community/rooms/{room}/messages', [CommunityChatController::class, 'store'])->whereNumber('room');
        Route::patch('community/messages/{message}', [CommunityChatController::class, 'moderate'])->whereNumber('message');
        Route::delete('community/messages/{message}', [CommunityChatController::class, 'destroy'])->whereNumber('message');
        Route::post('community/messages/{message}/reports', [CommunityChatController::class, 'report'])->whereNumber('message');
        Route::get('community/threads', [CommunityController::class, 'threads']);
        Route::get('community/threads/{thread}', [CommunityController::class, 'show'])->whereNumber('thread');
        Route::post('community/threads', [CommunityController::class, 'storeThread']);
        Route::post('community/threads/{thread}/replies', [CommunityController::class, 'storeReply'])->whereNumber('thread');
        Route::get('me', [AuthController::class, 'me']);
        Route::patch('me', [AuthController::class, 'update']);
        Route::put('me/password', [AuthController::class, 'updatePassword']);
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::patch('auth/me', [AuthController::class, 'update']);
    });
});
