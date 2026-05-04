# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html


# Add any project specific keep options here:

# React Native rules
-keep class com.facebook.react.bridge.CatalystInstanceImpl { *; }
-keep class com.facebook.react.bridge.JavaScriptExecutor { *; }
-keep class com.facebook.react.bridge.ReactBridge { *; }
-keep class com.facebook.react.bridge.ReadableNativeArray { *; }
-keep class com.facebook.react.bridge.ReadableNativeMap { *; }
-keep class com.facebook.react.bridge.WritableNativeArray { *; }
-keep class com.facebook.react.bridge.WritableNativeMap { *; }
-keep class com.facebook.react.module.annotations.ReactModule { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.soloader.SoLoader { *; }
-keep class com.facebook.soloader.NativeLoader { *; }

# Razorpay rules
-keep class com.razorpay.** {*;}
-dontwarn com.razorpay.**

# React Native Feature Flags
-keep class com.facebook.react.internal.featureflags.** { *; }
-keep class com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsCxxInterop { *; }

# Sentry rules
-keepattributes LineNumberTable,SourceFile
-keep class io.sentry.** { *; }
-dontwarn io.sentry.**

# Maintain line numbers for better crash reports
-keepattributes SourceFile,LineNumberTable
